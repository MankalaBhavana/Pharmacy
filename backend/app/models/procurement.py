from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import Date, ForeignKey, Integer, Numeric, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, now_col


class PurchaseRequisition(Base):
    __tablename__ = "purchase_requisition"
    id: Mapped[int] = mapped_column(primary_key=True)
    pr_no: Mapped[str] = mapped_column(String(30), unique=True)
    store_id: Mapped[int] = mapped_column(ForeignKey("store.id"))
    status: Mapped[str] = mapped_column(String(15), default="DRAFT")  # DRAFT | APPROVED | CONVERTED
    requested_by: Mapped[str | None] = mapped_column(String(100))
    notes: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = now_col()
    lines: Mapped[list["PRLine"]] = relationship(cascade="all", lazy="selectin")


class PRLine(Base):
    __tablename__ = "pr_line"
    id: Mapped[int] = mapped_column(primary_key=True)
    pr_id: Mapped[int] = mapped_column(ForeignKey("purchase_requisition.id"), index=True)
    item_id: Mapped[int] = mapped_column(ForeignKey("item.id"))
    qty: Mapped[int] = mapped_column(Integer)


class PurchaseOrder(Base):
    __tablename__ = "purchase_order"
    id: Mapped[int] = mapped_column(primary_key=True)
    po_no: Mapped[str] = mapped_column(String(30), unique=True)
    vendor_id: Mapped[int] = mapped_column(ForeignKey("vendor.id"))
    store_id: Mapped[int] = mapped_column(ForeignKey("store.id"))
    pr_id: Mapped[int | None] = mapped_column(ForeignKey("purchase_requisition.id"))
    status: Mapped[str] = mapped_column(String(15), default="OPEN")  # OPEN | PARTIAL | CLOSED
    expected_date: Mapped[date | None] = mapped_column(Date)
    created_at: Mapped[datetime] = now_col()
    lines: Mapped[list["POLine"]] = relationship(cascade="all", lazy="selectin")


class POLine(Base):
    __tablename__ = "po_line"
    id: Mapped[int] = mapped_column(primary_key=True)
    po_id: Mapped[int] = mapped_column(ForeignKey("purchase_order.id"), index=True)
    item_id: Mapped[int] = mapped_column(ForeignKey("item.id"))
    qty: Mapped[int] = mapped_column(Integer)
    received_qty: Mapped[int] = mapped_column(Integer, default=0)
    rate: Mapped[Decimal] = mapped_column(Numeric(12, 4), default=0)
    gst_rate: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=12)


class GRN(Base):
    __tablename__ = "grn"
    __table_args__ = (UniqueConstraint("vendor_id", "invoice_no", name="uq_grn_vendor_invoice"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    grn_no: Mapped[str] = mapped_column(String(30), unique=True)
    vendor_id: Mapped[int] = mapped_column(ForeignKey("vendor.id"))
    store_id: Mapped[int] = mapped_column(ForeignKey("store.id"))
    po_id: Mapped[int | None] = mapped_column(ForeignKey("purchase_order.id"))
    invoice_no: Mapped[str] = mapped_column(String(50))
    invoice_date: Mapped[date | None] = mapped_column(Date)
    freight: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=0)
    total_amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=0)
    source: Mapped[str] = mapped_column(String(10), default="MANUAL")  # MANUAL | CSV | OCR
    created_at: Mapped[datetime] = now_col()
    lines: Mapped[list["GRNLine"]] = relationship(cascade="all", lazy="selectin")


class GRNLine(Base):
    __tablename__ = "grn_line"
    id: Mapped[int] = mapped_column(primary_key=True)
    grn_id: Mapped[int] = mapped_column(ForeignKey("grn.id"), index=True)
    item_id: Mapped[int] = mapped_column(ForeignKey("item.id"))
    batch_id: Mapped[int] = mapped_column(ForeignKey("batch.id"))
    batch_no: Mapped[str] = mapped_column(String(50))
    mfg_date: Mapped[date | None] = mapped_column(Date)
    expiry_date: Mapped[date] = mapped_column(Date)
    qty: Mapped[int] = mapped_column(Integer)
    free_qty: Mapped[int] = mapped_column(Integer, default=0)
    rate: Mapped[Decimal] = mapped_column(Numeric(12, 4))
    mrp: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    discount_pct: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=0)
    gst_rate: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=12)
    landed_cost: Mapped[Decimal] = mapped_column(Numeric(12, 4))
    line_total: Mapped[Decimal] = mapped_column(Numeric(14, 2))


class PurchaseReturn(Base):
    __tablename__ = "purchase_return"
    id: Mapped[int] = mapped_column(primary_key=True)
    debit_note_no: Mapped[str] = mapped_column(String(30), unique=True)
    vendor_id: Mapped[int] = mapped_column(ForeignKey("vendor.id"))
    store_id: Mapped[int] = mapped_column(ForeignKey("store.id"))
    grn_id: Mapped[int | None] = mapped_column(ForeignKey("grn.id"))
    reason: Mapped[str | None] = mapped_column(Text)
    total_amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=0)
    created_at: Mapped[datetime] = now_col()
    lines: Mapped[list["PurchaseReturnLine"]] = relationship(cascade="all", lazy="selectin")


class PurchaseReturnLine(Base):
    __tablename__ = "purchase_return_line"
    id: Mapped[int] = mapped_column(primary_key=True)
    return_id: Mapped[int] = mapped_column(ForeignKey("purchase_return.id"), index=True)
    item_id: Mapped[int] = mapped_column(ForeignKey("item.id"))
    batch_id: Mapped[int] = mapped_column(ForeignKey("batch.id"))
    qty: Mapped[int] = mapped_column(Integer)
    rate: Mapped[Decimal] = mapped_column(Numeric(12, 4))
    gst_rate: Mapped[Decimal] = mapped_column(Numeric(5, 2))
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2))
