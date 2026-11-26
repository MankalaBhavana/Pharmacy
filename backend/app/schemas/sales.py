from typing import Literal

from decimal import Decimal

from app.schemas.common import ORM, BaseModel, Field, Money, PayMode, datetime


class SaleLineIn(BaseModel):
    item_id: int
    qty: int = Field(gt=0)
    discount_pct: Money = Field(Decimal(0), ge=0, le=100)
    batch_id: int | None = None  # manual batch pick; default is FEFO


class PaymentIn(BaseModel):
    mode: PayMode
    amount: Money = Field(gt=0)
    reference: str | None = None


class OPSaleIn(BaseModel):
    store_id: int
    sale_type: Literal["OP", "OTC"] = "OTC"
    patient_id: int | None = None
    prescription_id: int | None = None
    customer_name: str | None = None
    doctor_name: str | None = None
    bill_discount_pct: Money = Field(Decimal(0), ge=0, le=100)
    bill_discount_amount: Money = Field(Decimal(0), ge=0)
    acknowledge_warnings: bool = False
    lines: list[SaleLineIn] = Field(min_length=1)
    payments: list[PaymentIn] = Field(min_length=1)


class IPDispenseIn(BaseModel):
    admission_id: int
    store_id: int
    charge_to: Literal["IPD", "PAID"] = "IPD"
    doctor_name: str | None = None
    acknowledge_warnings: bool = False
    bill_discount_pct: Money = Field(Decimal(0), ge=0, le=100)
    lines: list[SaleLineIn] = Field(min_length=1)
    payments: list[PaymentIn] = []


class SaleLineOut(ORM):
    id: int
    item_id: int
    batch_id: int
    qty: int
    returned_qty: int
    mrp: Money
    discount_amount: Money
    net_amount: Money
    tax_amount: Money
    gst_rate: Money


class PaymentOut(ORM):
    mode: str
    amount: Money
    reference: str | None


class SaleOut(ORM):
    id: int
    invoice_no: str
    sale_type: str
    store_id: int
    patient_id: int | None
    admission_id: int | None
    customer_name: str | None
    doctor_name: str | None
    charge_to: str
    subtotal: Money
    discount_total: Money
    taxable_amount: Money
    tax_total: Money
    round_off: Money
    net_amount: Money
    status: str
    created_at: datetime
    lines: list[SaleLineOut]
    payments: list[PaymentOut]


class SaleResult(BaseModel):
    sale: SaleOut
    warnings: list[dict] = []


class CheckIn(BaseModel):
    item_ids: list[int]
    patient_id: int | None = None


class RxLineIn(BaseModel):
    item_id: int
    qty: int = Field(gt=0)
    dosage: str | None = None


class RxIn(BaseModel):
    patient_id: int
    doctor_name: str
    lines: list[RxLineIn] = Field(min_length=1)


class RxLineOut(ORM, RxLineIn):
    id: int


class RxOut(ORM):
    id: int
    rx_no: str
    patient_id: int
    doctor_name: str
    status: str
    created_at: datetime
    lines: list[RxLineOut]


class IndentLineIn(BaseModel):
    item_id: int
    qty: int = Field(gt=0)


class IndentIn(BaseModel):
    admission_id: int
    requested_by: str | None = None
    lines: list[IndentLineIn] = Field(min_length=1)


class IndentLineOut(ORM):
    id: int
    item_id: int
    qty_requested: int
    qty_issued: int


class IndentOut(ORM):
    id: int
    indent_no: str
    admission_id: int
    status: str
    requested_by: str | None
    created_at: datetime
    lines: list[IndentLineOut]


class FulfilIn(BaseModel):
    store_id: int
    charge_to: Literal["IPD", "PAID"] = "IPD"
    payments: list[PaymentIn] = []
    allow_partial: bool = True
    acknowledge_warnings: bool = False


class FulfilOut(BaseModel):
    sale: SaleOut
    indent: IndentOut
    warnings: list[dict] = []


class ReturnLineIn(BaseModel):
    sale_line_id: int
    qty: int = Field(gt=0)


class SaleReturnIn(BaseModel):
    sale_id: int
    refund_mode: PayMode | None = "CASH"
    reason: str | None = None
    lines: list[ReturnLineIn] = Field(min_length=1)


class SaleReturnOut(ORM):
    id: int
    return_no: str
    sale_id: int
    sale_type: str
    refund_mode: str
    total_refund: Money
    created_at: datetime

