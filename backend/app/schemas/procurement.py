from decimal import Decimal

from app.schemas.common import ORM, BaseModel, Field, Money, date, datetime


class PRLineIn(BaseModel):
    item_id: int
    qty: int = Field(gt=0)


class PRIn(BaseModel):
    store_id: int
    requested_by: str | None = None
    notes: str | None = None
    lines: list[PRLineIn] = Field(min_length=1)


class PRLineOut(ORM, PRLineIn):
    id: int


class PROut(ORM):
    id: int
    pr_no: str
    store_id: int
    status: str
    requested_by: str | None
    created_at: datetime
    lines: list[PRLineOut]


class POLineIn(BaseModel):
    item_id: int
    qty: int = Field(gt=0)
    rate: Money = Field(Decimal(0), ge=0)
    gst_rate: Money | None = None


class POIn(BaseModel):
    vendor_id: int
    store_id: int
    pr_id: int | None = None
    expected_date: date | None = None
    lines: list[POLineIn] = Field(min_length=1)


class POLineOut(ORM):
    id: int
    item_id: int
    qty: int
    received_qty: int
    rate: Money
    gst_rate: Money


class POOut(ORM):
    id: int
    po_no: str
    vendor_id: int
    store_id: int
    status: str
    expected_date: date | None
    created_at: datetime
    lines: list[POLineOut]


class GRNLineIn(BaseModel):
    item_id: int
    batch_no: str = Field(min_length=1, max_length=50)
    mfg_date: date | None = None
    expiry_date: date
    qty: int = Field(ge=0)
    free_qty: int = Field(0, ge=0)
    rate: Money = Field(ge=0)
    mrp: Money = Field(ge=0)
    discount_pct: Money = Field(Decimal(0), ge=0, le=100)
    gst_rate: Money | None = None
    rack: str | None = None


class GRNIn(BaseModel):
    vendor_id: int
    store_id: int
    invoice_no: str = Field(min_length=1, max_length=50)
    invoice_date: date | None = None
    freight: Money = Field(Decimal(0), ge=0)
    po_id: int | None = None
    source: str = "MANUAL"
    lines: list[GRNLineIn] = Field(min_length=1)


class GRNLineOut(ORM):
    id: int
    item_id: int
    batch_id: int
    batch_no: str
    mfg_date: date | None
    expiry_date: date
    qty: int
    free_qty: int
    rate: Money
    mrp: Money
    discount_pct: Money
    gst_rate: Money
    landed_cost: Money
    line_total: Money


class GRNOut(ORM):
    id: int
    grn_no: str
    vendor_id: int
    store_id: int
    po_id: int | None
    invoice_no: str
    invoice_date: date | None
    freight: Money
    total_amount: Money
    source: str
    created_at: datetime
    lines: list[GRNLineOut]


class ExtractedLine(BaseModel):
    item_name: str | None = None
    item_id: int | None = None
    match_score: float = 0
    batch_no: str | None = None
    mfg_date: str | None = None
    expiry_date: str | None = None
    qty: int | None = None
    free_qty: int = 0
    rate: float | None = None
    mrp: float | None = None
    gst_rate: float | None = None
    discount_pct: float = 0
    hsn: str | None = None
    warnings: list[str] = []


class ExtractOut(BaseModel):
    source: str
    filename: str
    lines: list[ExtractedLine]


class PRetLineIn(BaseModel):
    batch_id: int
    qty: int = Field(gt=0)
    rate: Money | None = None


class PRetIn(BaseModel):
    vendor_id: int
    store_id: int
    grn_id: int | None = None
    reason: str | None = None
    lines: list[PRetLineIn] = Field(min_length=1)


class PRetOut(ORM):
    id: int
    debit_note_no: str
    vendor_id: int
    store_id: int
    total_amount: Money
    reason: str | None
    created_at: datetime
