from datetime import date
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.errors import Conflict, ExpiredBatch, NotFound, ValidationFailed
from app.models import (
    GRN, Batch, GRNLine, Item, POLine, PRLine, PurchaseOrder, PurchaseRequisition, PurchaseReturn,
    PurchaseReturnLine, Store, Vendor,
)
from app.services import inventory
from app.services.numbering import next_doc_no

D = Decimal


def q2(x) -> Decimal:
    return D(x).quantize(D("0.01"), ROUND_HALF_UP)


def q4(x) -> Decimal:
    return D(x).quantize(D("0.0001"), ROUND_HALF_UP)


def _need(s: Session, model, pk, label):
    obj = s.get(model, pk)
    if obj is None:
        raise NotFound(f"{label} {pk} not found")
    return obj


# ---------- PR / PO ----------
def create_pr(s: Session, store_id: int, lines: list[dict], requested_by=None, notes=None) -> PurchaseRequisition:
    _need(s, Store, store_id, "Store")
    pr = PurchaseRequisition(pr_no=next_doc_no(s, "PR"), store_id=store_id, requested_by=requested_by, notes=notes)
    for ln in lines:
        _need(s, Item, ln["item_id"], "Item")
        pr.lines.append(PRLine(item_id=ln["item_id"], qty=ln["qty"]))
    s.add(pr)
    s.flush()
    return pr


def create_po(s: Session, vendor_id: int, store_id: int, lines: list[dict], pr_id=None, expected_date=None) -> PurchaseOrder:
    _need(s, Vendor, vendor_id, "Vendor")
    _need(s, Store, store_id, "Store")
    po = PurchaseOrder(po_no=next_doc_no(s, "PO"), vendor_id=vendor_id, store_id=store_id,
                       pr_id=pr_id, expected_date=expected_date)
    for ln in lines:
        item = _need(s, Item, ln["item_id"], "Item")
        po.lines.append(POLine(item_id=item.id, qty=ln["qty"], rate=ln.get("rate", 0),
                               gst_rate=ln.get("gst_rate", item.gst_rate)))
    s.add(po)
    if pr_id:
        pr = _need(s, PurchaseRequisition, pr_id, "PR")
        pr.status = "CONVERTED"
    s.flush()
    return po


# ---------- GRN ----------
def create_grn(s: Session, *, vendor_id: int, store_id: int, invoice_no: str, lines: list[dict],
               invoice_date: date | None = None, freight=0, po_id: int | None = None,
               source: str = "MANUAL") -> GRN:
    """Receive goods: creates/reuses batches and adds stock atomically with the GRN document."""
    _need(s, Vendor, vendor_id, "Vendor")
    _need(s, Store, store_id, "Store")
    if not lines:
        raise ValidationFailed("GRN needs at least one line")
    dup = s.scalar(select(GRN.id).where(GRN.vendor_id == vendor_id, GRN.invoice_no == invoice_no))
    if dup:
        raise Conflict(f"Invoice {invoice_no} from this vendor was already received (GRN id {dup})")

    today = date.today()
    freight = D(freight)
    taxables = []
    for ln in lines:
        base = D(ln["rate"]) * ln["qty"] * (1 - D(ln.get("discount_pct", 0)) / 100)
        taxables.append(base)
    total_taxable = sum(taxables) or D(1)

    grn = GRN(grn_no=next_doc_no(s, "GRN"), vendor_id=vendor_id, store_id=store_id, po_id=po_id,
              invoice_no=invoice_no, invoice_date=invoice_date, freight=freight, source=source)
    s.add(grn)
    try:
        s.flush()
    except IntegrityError as e:  # concurrent duplicate invoice
        raise Conflict(f"Invoice {invoice_no} from this vendor was already received") from e

    total = D(0)
    # process in item order → consistent advisory-lock order across concurrent receipts
    order = sorted(range(len(lines)), key=lambda i: (lines[i]["item_id"], lines[i]["batch_no"]))
    for i in order:
        ln = lines[i]
        item = _need(s, Item, ln["item_id"], "Item")
        qty, free = int(ln["qty"]), int(ln.get("free_qty", 0))
        if qty < 0 or free < 0 or qty + free <= 0:
            raise ValidationFailed(f"{item.brand_name}: quantity must be positive")
        expiry, mfg = ln["expiry_date"], ln.get("mfg_date")
        if expiry <= today:
            raise ExpiredBatch(f"{item.brand_name} batch {ln['batch_no']}: expiry {expiry} is not in the future — cannot receive")
        if mfg and mfg >= expiry:
            raise ValidationFailed(f"{item.brand_name} batch {ln['batch_no']}: manufacturing date must precede expiry")
        disc, gst = D(ln.get("discount_pct", 0)), D(ln.get("gst_rate", item.gst_rate))
        taxable = taxables[i]
        tax = taxable * gst / 100
        freight_share = freight * taxable / total_taxable
        line_total = taxable + tax
        landed = q4((taxable + tax + freight_share) / (qty + free))  # free units dilute the cost

        inventory.lock_item(s, item.id)
        batch = s.scalar(select(Batch).where(Batch.item_id == item.id, Batch.batch_no == ln["batch_no"]).with_for_update())
        if batch is None:
            batch = Batch(item_id=item.id, batch_no=ln["batch_no"], mfg_date=mfg, expiry_date=expiry,
                          mrp=ln["mrp"], purchase_rate=ln["rate"], landed_cost=landed)
            s.add(batch)
            s.flush()
        else:
            if batch.expiry_date != expiry:
                raise Conflict(f"Batch {batch.batch_no} of {item.brand_name} exists with expiry {batch.expiry_date}, not {expiry}")
            batch.mrp, batch.purchase_rate, batch.landed_cost = ln["mrp"], ln["rate"], landed
        grn.lines.append(GRNLine(
            item_id=item.id, batch_id=batch.id, batch_no=batch.batch_no, mfg_date=mfg, expiry_date=expiry,
            qty=qty, free_qty=free, rate=ln["rate"], mrp=ln["mrp"], discount_pct=disc, gst_rate=gst,
            landed_cost=landed, line_total=q2(line_total),
        ))
        s.flush()
        inventory.add_stock(s, batch, store_id, qty + free, "GRN", "GRN", grn.id, rack=ln.get("rack"))
        total += line_total
        if po_id:
            _apply_po_receipt(s, po_id, item.id, qty)
    grn.total_amount = q2(total + freight)
    if po_id:
        _close_po_if_done(s, po_id)
    s.flush()
    return grn


def _apply_po_receipt(s, po_id, item_id, qty):
    pol = s.scalars(select(POLine).where(POLine.po_id == po_id, POLine.item_id == item_id).with_for_update()).first()
    if pol:
        pol.received_qty += qty


def _close_po_if_done(s, po_id):
    s.flush()
    po = s.get(PurchaseOrder, po_id)
    s.refresh(po)
    done = all(l.received_qty >= l.qty for l in po.lines)
    any_rcv = any(l.received_qty > 0 for l in po.lines)
    po.status = "CLOSED" if done else ("PARTIAL" if any_rcv else "OPEN")


# ---------- Purchase return / debit note ----------
def create_purchase_return(s: Session, vendor_id: int, store_id: int, lines: list[dict],
                           grn_id: int | None = None, reason: str | None = None) -> PurchaseReturn:
    _need(s, Vendor, vendor_id, "Vendor")
    _need(s, Store, store_id, "Store")
    pr = PurchaseReturn(debit_note_no=next_doc_no(s, "PRN"), vendor_id=vendor_id, store_id=store_id,
                        grn_id=grn_id, reason=reason)
    s.add(pr)
    s.flush()
    total = D(0)
    for ln in sorted(lines, key=lambda l: l["batch_id"]):
        batch = inventory.require_batch(s, ln["batch_id"])
        # returning expired / damaged goods to the vendor is the main use case, so expiry is allowed
        inventory.remove_stock(s, batch, store_id, ln["qty"], "PURCHASE_RETURN", "PRN", pr.id, allow_expired=True)
        item = s.get(Item, batch.item_id)
        rate = D(ln.get("rate", batch.purchase_rate))
        gst = D(ln.get("gst_rate", item.gst_rate))
        amount = q2(rate * ln["qty"] * (1 + gst / 100))
        pr.lines.append(PurchaseReturnLine(item_id=item.id, batch_id=batch.id, qty=ln["qty"], rate=rate,
                                           gst_rate=gst, amount=amount))
        total += amount
    pr.total_amount = q2(total)
    s.flush()
    return pr
