from typing import Literal

from app.schemas.common import ORM, BaseModel, Field, Money, date, datetime


class BatchStockOut(BaseModel):
    batch_id: int
    item_id: int
    item_name: str
    generic_name: str
    batch_no: str
    expiry_date: date
    expired: bool
    days_to_expiry: int
    store_id: int
    store_name: str
    quantity: int
    mrp: Money
    landed_cost: Money
    rack: str | None = None


class TransferLineIn(BaseModel):
    item_id: int
    qty: int = Field(gt=0)


class TransferIn(BaseModel):
    from_store_id: int
    to_store_id: int
    note: str | None = None
    lines: list[TransferLineIn] = Field(min_length=1)


class TransferLineOut(ORM):
    item_id: int
    batch_id: int
    qty: int


class TransferOut(ORM):
    id: int
    transfer_no: str
    from_store_id: int
    to_store_id: int
    created_at: datetime
    lines: list[TransferLineOut]


class AdjustIn(BaseModel):
    batch_id: int
    store_id: int
    physical_qty: int = Field(ge=0)
    reason: Literal["AUDIT", "DAMAGE", "EXPIRY_WRITEOFF", "OTHER"] = "AUDIT"
    note: str | None = None


class AdjustOut(ORM):
    id: int
    adjustment_no: str
    batch_id: int
    store_id: int
    system_qty: int
    physical_qty: int
    delta: int
    reason: str
    created_at: datetime


class MovementOut(ORM):
    id: int
    batch_id: int
    item_id: int
    store_id: int
    qty_delta: int
    movement_type: str
    ref_type: str | None
    ref_id: int | None
    created_at: datetime
