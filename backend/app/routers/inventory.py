from datetime import date

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_session
from app.models import Batch, Item, StockBalance, StockMovement, Store
from app.schemas.stock import AdjustIn, AdjustOut, BatchStockOut, MovementOut, TransferIn, TransferOut
from app.services import inventory

router = APIRouter(tags=["inventory"])


@router.get("/stock", response_model=list[BatchStockOut])
def batch_stock(store_id: int | None = None, item_id: int | None = None, q: str | None = None,
                include_zero: bool = False, limit: int = Query(500, le=5000), s: Session = Depends(get_session)):
    stmt = (select(Batch, Item, StockBalance, Store)
            .join(Item, Item.id == Batch.item_id).join(StockBalance, StockBalance.batch_id == Batch.id)
            .join(Store, Store.id == StockBalance.store_id)
            .order_by(Item.brand_name, Batch.expiry_date).limit(limit))
    if not include_zero:
        stmt = stmt.where(StockBalance.quantity > 0)
    if store_id:
        stmt = stmt.where(StockBalance.store_id == store_id)
    if item_id:
        stmt = stmt.where(Batch.item_id == item_id)
    if q:
        stmt = stmt.where(Item.brand_name.ilike(f"%{q}%") | Item.generic_name.ilike(f"%{q}%") | Batch.batch_no.ilike(f"%{q}%"))
    today = date.today()
    return [BatchStockOut(
        batch_id=b.id, item_id=i.id, item_name=i.brand_name, generic_name=i.generic_name, batch_no=b.batch_no,
        expiry_date=b.expiry_date, expired=b.expiry_date < today, days_to_expiry=(b.expiry_date - today).days,
        store_id=st.id, store_name=st.name, quantity=bal.quantity, mrp=b.mrp, landed_cost=b.landed_cost, rack=bal.rack)
        for b, i, bal, st in s.execute(stmt)]


@router.post("/transfers", response_model=TransferOut, status_code=201)
def transfer(body: TransferIn, s: Session = Depends(get_session)):
    return inventory.transfer_stock(s, body.from_store_id, body.to_store_id,
                                    [(l.item_id, l.qty) for l in body.lines], body.note)


@router.post("/adjustments", response_model=AdjustOut, status_code=201)
def adjust(body: AdjustIn, s: Session = Depends(get_session)):
    return inventory.adjust_stock(s, body.batch_id, body.store_id, body.physical_qty, body.reason, body.note)


@router.get("/movements", response_model=list[MovementOut])
def movements(item_id: int | None = None, store_id: int | None = None, limit: int = Query(200, le=2000),
              s: Session = Depends(get_session)):
    stmt = select(StockMovement).order_by(StockMovement.id.desc()).limit(limit)
    if item_id:
        stmt = stmt.where(StockMovement.item_id == item_id)
    if store_id:
        stmt = stmt.where(StockMovement.store_id == store_id)
    return s.scalars(stmt).all()
