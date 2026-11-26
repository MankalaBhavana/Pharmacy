from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import CheckConstraint, Date, ForeignKey, Integer, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, now_col


class Prescription(Base):
    __tablename__ = "prescription"
    id: Mapped[int] = mapped_column(primary_key=True)
    rx_no: Mapped[str] = mapped_column(String(30), unique=True)
    patient_id: Mapped[int] = mapped_column(ForeignKey("patient.id"), index=True)
    doctor_name: Mapped[str] = mapped_column(String(150))
    status: Mapped[str] = mapped_column(String(15), default="OPEN")  # OPEN | DISPENSED
    created_at: Mapped[datetime] = now_col()
    lines: Mapped[list["PrescriptionLine"]] = relationship(cascade="all", lazy="selectin")


class PrescriptionLine(Base):
    __tablename__ = "prescription_line"
    id: Mapped[int] = mapped_column(primary_key=True)
    prescription_id: Mapped[int] = mapped_column(ForeignKey("prescription.id"), index=True)
    item_id: Mapped[int] = mapped_column(ForeignKey("item.id"))
    qty: Mapped[int] = mapped_column(Integer)
    dosage: Mapped[str | None] = mapped_column(String(100))


class WardIndent(Base):
    __tablename__ = "ward_indent"
    id: Mapped[int] = mapped_column(primary_key=True)
    indent_no: Mapped[str] = mapped_column(String(30), unique=True)
    admission_id: Mapped[int] = mapped_column(ForeignKey("admission.id"), index=True)
    status: Mapped[str] = mapped_column(String(15), default="PENDING", index=True)  # PENDING | PARTIAL | FULFILLED
    requested_by: Mapped[str | None] = mapped_column(String(100))
    created_at: Mapped[datetime] = now_col()
    lines: Mapped[list["WardIndentLine"]] = relationship(cascade="all", lazy="selectin")


class WardIndentLine(Base):
    __tablename__ = "ward_indent_line"
    id: Mapped[int] = mapped_column(primary_key=True)
    indent_id: Mapped[int] = mapped_column(ForeignKey("ward_indent.id"), index=True)
    item_id: Mapped[int] = mapped_column(ForeignKey("item.id"))
    qty_requested: Mapped[int] = mapped_column(Integer)
    qty_issued: Mapped[int] = mapped_column(Integer, default=0)


class Sale(Base):
    __tablename__ = "sale"
    id: Mapped[int] = mapped_column(primary_key=True)
    invoice_no: Mapped[str] = mapped_column(String(30), unique=True)
    sale_type: Mapped[str] = mapped_column(String(5), index=True)  # OP | OTC | IP
    store_id: Mapped[int] = mapped_column(ForeignKey("store.id"))
    patient_id: Mapped[int | None] = mapped_column(ForeignKey("patient.id"))
    admission_id: Mapped[int | None] = mapped_column(ForeignKey("admission.id"), index=True)
    prescription_id: Mapped[int | None] = mapped_column(ForeignKey("prescription.id"))
    indent_id: Mapped[int | None] = mapped_column(ForeignKey("ward_indent.id"))
    customer_name: Mapped[str | None] = mapped_column(String(150))
    doctor_name: Mapped[str | None] = mapped_column(String(150))
    charge_to: Mapped[str] = mapped_column(String(5), default="PAID")  # PAID | IPD
    subtotal: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=0)
    discount_total: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=0)
    taxable_amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=0)
    tax_total: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=0)
    round_off: Mapped[Decimal] = mapped_column(Numeric(6, 2), default=0)
    net_amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=0)
    status: Mapped[str] = mapped_column(String(20), default="COMPLETED")
    created_at: Mapped[datetime] = now_col()
    lines: Mapped[list["SaleLine"]] = relationship(cascade="all", lazy="selectin", order_by="SaleLine.id")
    payments: Mapped[list["Payment"]] = relationship(cascade="all", lazy="selectin")


class SaleLine(Base):
    __tablename__ = "sale_line"
    __table_args__ = (CheckConstraint("returned_qty >= 0 AND returned_qty <= qty", name="return_within_qty"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    sale_id: Mapped[int] = mapped_column(ForeignKey("sale.id"), index=True)
    item_id: Mapped[int] = mapped_column(ForeignKey("item.id"), index=True)
    batch_id: Mapped[int] = mapped_column(ForeignKey("batch.id"))
    store_id: Mapped[int] = mapped_column(ForeignKey("store.id"))
    qty: Mapped[int] = mapped_column(Integer)
    returned_qty: Mapped[int] = mapped_column(Integer, default=0)
    mrp: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    discount_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=0)
    net_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    taxable_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    tax_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    gst_rate: Mapped[Decimal] = mapped_column(Numeric(5, 2))


class Payment(Base):
    __tablename__ = "payment"
    id: Mapped[int] = mapped_column(primary_key=True)
    sale_id: Mapped[int] = mapped_column(ForeignKey("sale.id"), index=True)
    mode: Mapped[str] = mapped_column(String(10))  # CASH | CARD | UPI | CREDIT
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    reference: Mapped[str | None] = mapped_column(String(60))
    created_at: Mapped[datetime] = now_col()


class SaleReturn(Base):
    __tablename__ = "sale_return"
    id: Mapped[int] = mapped_column(primary_key=True)
    return_no: Mapped[str] = mapped_column(String(30), unique=True)
    sale_id: Mapped[int] = mapped_column(ForeignKey("sale.id"), index=True)
    sale_type: Mapped[str] = mapped_column(String(5))
    refund_mode: Mapped[str] = mapped_column(String(10))  # CASH | CARD | UPI | CREDIT | IPD
    total_refund: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    reason: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = now_col()
    lines: Mapped[list["SaleReturnLine"]] = relationship(cascade="all", lazy="selectin")


class SaleReturnLine(Base):
    __tablename__ = "sale_return_line"
    id: Mapped[int] = mapped_column(primary_key=True)
    return_id: Mapped[int] = mapped_column(ForeignKey("sale_return.id"), index=True)
    sale_line_id: Mapped[int] = mapped_column(ForeignKey("sale_line.id"))
    qty: Mapped[int] = mapped_column(Integer)
    refund_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    taxable_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    tax_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2))


class IPCharge(Base):
    """Charge posted to the patient's IPD billing account (negative = credit for a return)."""

    __tablename__ = "ip_charge"
    id: Mapped[int] = mapped_column(primary_key=True)
    admission_id: Mapped[int] = mapped_column(ForeignKey("admission.id"), index=True)
    sale_id: Mapped[int | None] = mapped_column(ForeignKey("sale.id"))
    kind: Mapped[str] = mapped_column(String(10))  # PHARMACY | RETURN
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    created_at: Mapped[datetime] = now_col()


class ScheduleRegister(Base):
    """Schedule H1 / X / Narcotic dispensing register."""

    __tablename__ = "schedule_register"
    id: Mapped[int] = mapped_column(primary_key=True)
    sale_id: Mapped[int] = mapped_column(ForeignKey("sale.id"), index=True)
    item_id: Mapped[int] = mapped_column(ForeignKey("item.id"), index=True)
    batch_id: Mapped[int] = mapped_column(ForeignKey("batch.id"))
    schedule: Mapped[str] = mapped_column(String(10), index=True)
    qty: Mapped[int] = mapped_column(Integer)
    patient_name: Mapped[str | None] = mapped_column(String(150))
    patient_id: Mapped[int | None] = mapped_column(ForeignKey("patient.id"))
    doctor_name: Mapped[str | None] = mapped_column(String(150))
    created_at: Mapped[datetime] = now_col()
