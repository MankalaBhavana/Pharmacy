"""Stock engine. Every quantity change goes through this module.

Concurrency model (PostgreSQL, READ COMMITTED):
  1. a per-item transaction-scoped advisory lock (taken in ascending item_id order by
     multi-item callers) removes lock-order deadlocks between concurrent operations;
  2. candidate StockBalance rows are read with SELECT ... FOR UPDATE, so quantities seen are
     the committed latest and cannot change until this transaction ends;
  3. a CHECK (quantity >= 0) constraint is the last line of defence.
"""
from datetime import date
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.errors import ExpiredBatch, InsufficientStock, NotFound, ValidationFailed
from app.models import (
    Batch, Item, StockAdjustment, StockBalance, StockMovement, StockTransfer, StockTransferLine, Store,
)
from app.services.numbering import next_doc_no

ADVISORY_NS = 7001


def lock_item(s: Session, item_id: int) -> None:
    s.execute(select(func.pg_advisory_xact_lock(ADVISORY_NS, item_id)))


def _movement(s, batch: Batch, store_id, delta, mtype, ref_type=None, ref_id=None, note=None):
    s.add(StockMovement(
        batch_id=batch.id, item_id=batch.item_id, store_id=store_id, qty_delta=delta,
        movement_type=mtype, ref_type=ref_type, ref_id=ref_id, note=note,
    ))


def lock_balance(s: Session, batch_id: int, store_id: int, create: bool = False) -> StockBalance | None:
    if create:
        s.execute(
            pg_insert(StockBalance)
            .values(batch_id=batch_id, store_id=store_id, quantity=0)
            .on_conflict_do_nothing(index_elements=["batch_id", "store_id"])
        )
    return s.execute(
        select(StockBalance)
        .where(StockBalance.batch_id == batch_id, StockBalance.store_id == store_id)
        .with_for_update()
    ).scalar_one_or_none()


def add_stock(s: Session, batch: Batch, store_id: int, qty: int, mtype: str,
              ref_type: str | None = None, ref_id: int | None = None, note: str | None = None,
              rack: str | None = None) -> None:
    if qty <= 0:
        raise ValidationFailed("Quantity must be positive")
    lock_item(s, batch.item_id)
    bal = lock_balance(s, batch.id, store_id, create=True)
    bal.quantity += qty
    if rack:
        bal.rack = rack
    _movement(s, batch, store_id, qty, mtype, ref_type, ref_id, note)


def remove_stock(s: Session, batch: Batch, store_id: int, qty: int, mtype: str,
                 ref_type: str | None = None, ref_id: int | None = None, note: str | None = None,
                 allow_expired: bool = False) -> None:
    if qty <= 0:
        raise ValidationFailed("Quantity must be positive")
    if batch.expiry_date < date.today() and not allow_expired:
        raise ExpiredBatch(f"Batch {batch.batch_no} expired on {batch.expiry_date}; it is blocked")
    lock_item(s, batch.item_id)
    bal = lock_balance(s, batch.id, store_id)
    have = bal.quantity if bal else 0
    if have < qty:
        raise InsufficientStock(
            f"Batch {batch.batch_no}: requested {qty}, available {have}",
            batch_id=batch.id, requested=qty, available=have,
        )
    bal.quantity = have - qty
    _movement(s, batch, store_id, -qty, mtype, ref_type, ref_id, note)


def available_qty(s: Session, item_id: int, store_id: int) -> tuple[int, int]:
    """(usable, expired) quantity for an item in a store (unlocked read, for display only)."""
    rows = s.execute(
        select(Batch.expiry_date, func.sum(StockBalance.quantity))
        .join(StockBalance, StockBalance.batch_id == Batch.id)
        .where(Batch.item_id == item_id, StockBalance.store_id == store_id)
        .group_by(Batch.expiry_date)
    ).all()
    today = date.today()
    ok = sum(int(q) for d, q in rows if d >= today)
    bad = sum(int(q) for d, q in rows if d < today)
    return ok, bad


def issue_fefo(s: Session, item_id: int, store_id: int, qty: int, mtype: str,
               ref_type: str | None = None, ref_id: int | None = None, note: str | None = None,
               batch_id: int | None = None) -> list[tuple[Batch, int]]:
    """Deduct `qty` of an item using First-Expiry-First-Out; expired batches are never used.

    If `batch_id` is given, only that batch is used (manual batch pick).
    Returns [(batch, qty_taken)] ordered by expiry.
    """
    if qty <= 0:
        raise ValidationFailed("Quantity must be positive")
    lock_item(s, item_id)
    today = date.today()
    q = (
        select(StockBalance, Batch)
        .join(Batch, Batch.id == StockBalance.batch_id)
        .where(Batch.item_id == item_id, StockBalance.store_id == store_id, StockBalance.quantity > 0)
        .order_by(Batch.expiry_date, Batch.id)
        .with_for_update(of=StockBalance)
    )
    if batch_id is not None:
        q = q.where(Batch.id == batch_id)
    rows = s.execute(q).all()
    usable = [(bal, b) for bal, b in rows if b.expiry_date >= today]
    expired_qty = sum(bal.quantity for bal, b in rows if b.expiry_date < today)
    available = sum(bal.quantity for bal, _ in usable)
    if available < qty:
        name = s.get(Item, item_id)
        label = name.brand_name if name else f"item {item_id}"
        raise InsufficientStock(
            f"Insufficient non-expired stock for {label}: requested {qty}, available {available}"
            + (f" ({expired_qty} expired units blocked)" if expired_qty else ""),
            item_id=item_id, requested=qty, available=available, expired_blocked=expired_qty,
        )
    out: list[tuple[Batch, int]] = []
    remaining = qty
    for bal, b in usable:
        take = min(bal.quantity, remaining)
        bal.quantity -= take
        _movement(s, b, store_id, -take, mtype, ref_type, ref_id, note)
        out.append((b, take))
        remaining -= take
        if remaining == 0:
            break
    return out


def transfer_stock(s: Session, from_store_id: int, to_store_id: int,
                   lines: list[tuple[int, int]], note: str | None = None) -> StockTransfer:
    if from_store_id == to_store_id:
        raise ValidationFailed("Source and destination store must differ")
    for sid in (from_store_id, to_store_id):
        if s.get(Store, sid) is None:
            raise NotFound(f"Store {sid} not found")
    tr = StockTransfer(transfer_no=next_doc_no(s, "TRF"), from_store_id=from_store_id,
                       to_store_id=to_store_id, note=note)
    s.add(tr)
    s.flush()
    for item_id, qty in sorted(lines):
        for batch, taken in issue_fefo(s, item_id, from_store_id, qty, "TRANSFER_OUT", "TRANSFER", tr.id):
            add_stock(s, batch, to_store_id, taken, "TRANSFER_IN", "TRANSFER", tr.id)
            tr.lines.append(StockTransferLine(item_id=item_id, batch_id=batch.id, qty=taken))
    s.flush()
    return tr


def adjust_stock(s: Session, batch_id: int, store_id: int, physical_qty: int,
                 reason: str, note: str | None = None) -> StockAdjustment:
    """Stock audit / adjustment: set the batch quantity to the physically counted value."""
    if physical_qty < 0:
        raise ValidationFailed("Physical quantity cannot be negative")
    batch = s.get(Batch, batch_id)
    if batch is None:
        raise NotFound("Batch not found")
    lock_item(s, batch.item_id)
    bal = lock_balance(s, batch_id, store_id, create=True)
    delta = physical_qty - bal.quantity
    adj = StockAdjustment(
        adjustment_no=next_doc_no(s, "ADJ"), batch_id=batch_id, store_id=store_id,
        system_qty=bal.quantity, physical_qty=physical_qty, delta=delta, reason=reason, note=note,
    )
    bal.quantity = physical_qty
    s.add(adj)
    s.flush()
    if delta:
        _movement(s, batch, store_id, delta, "ADJUSTMENT", "ADJUSTMENT", adj.id, f"{reason}: {note or ''}".strip())
    return adj


def require_batch(s: Session, batch_id: int) -> Batch:
    b = s.get(Batch, batch_id)
    if b is None:
        raise NotFound(f"Batch {batch_id} not found")
    return b


def money(x) -> Decimal:
    return Decimal(str(x))

