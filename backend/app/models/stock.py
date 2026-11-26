from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import CheckConstraint, Date, ForeignKey, Index, Integer, Numeric, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, now_col


class Batch(Base):
    __tablename__ = "batch"
    __table_args__ = (UniqueConstraint("item_id", "batch_no", name="uq_batch_item_batchno"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    item_id: Mapped[int] = mapped_column(ForeignKey("item.id"), index=True)
    batch_no: Mapped[str] = mapped_column(String(50))
    mfg_date: Mapped[date | None] = mapped_column(Date)
    expiry_date: Mapped[date] = mapped_column(Date, index=True)
    mrp: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=0)
    purchase_rate: Mapped[Decimal] = mapped_column(Numeric(12, 4), default=0)
    landed_cost: Mapped[Decimal] = mapped_column(Numeric(12, 4), default=0)
    created_at: Mapped[datetime] = now_col()


class StockBalance(Base):
    """Quantity of one batch in one store. The row lock on this table is the concurrency guard."""

    __tablename__ = "stock_balance"
    __table_args__ = (
        UniqueConstraint("batch_id", "store_id", name="uq_stock_balance_batch_store"),
        CheckConstraint("quantity >= 0", name="non_negative_qty"),
        Index("ix_stock_balance_store", "store_id"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    batch_id: Mapped[int] = mapped_column(ForeignKey("batch.id"))
    store_id: Mapped[int] = mapped_column(ForeignKey("store.id"))
    quantity: Mapped[int] = mapped_column(Integer, default=0)
    rack: Mapped[str | None] = mapped_column(String(50))  # rack / shelf location


class StockMovement(Base):
    """Immutable ledger; every quantity change writes one row."""

    __tablename__ = "stock_movement"
    id: Mapped[int] = mapped_column(primary_key=True)
    batch_id: Mapped[int] = mapped_column(ForeignKey("batch.id"), index=True)
    item_id: Mapped[int] = mapped_column(ForeignKey("item.id"), index=True)
    store_id: Mapped[int] = mapped_column(ForeignKey("store.id"), index=True)
    qty_delta: Mapped[int] = mapped_column(Integer)
    movement_type: Mapped[str] = mapped_column(String(20), index=True)
    # GRN | OP_SALE | IP_SALE | SALE_RETURN | PURCHASE_RETURN | TRANSFER_OUT | TRANSFER_IN | ADJUSTMENT
    ref_type: Mapped[str | None] = mapped_column(String(20))
    ref_id: Mapped[int | None] = mapped_column(Integer)
    note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = now_col()


class StockTransfer(Base):
    __tablename__ = "stock_transfer"
    id: Mapped[int] = mapped_column(primary_key=True)
    transfer_no: Mapped[str] = mapped_column(String(30), unique=True)
    from_store_id: Mapped[int] = mapped_column(ForeignKey("store.id"))
    to_store_id: Mapped[int] = mapped_column(ForeignKey("store.id"))
    note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = now_col()
    lines: Mapped[list["StockTransferLine"]] = relationship(cascade="all", lazy="selectin")


class StockTransferLine(Base):
    __tablename__ = "stock_transfer_line"
    id: Mapped[int] = mapped_column(primary_key=True)
    transfer_id: Mapped[int] = mapped_column(ForeignKey("stock_transfer.id"), index=True)
    item_id: Mapped[int] = mapped_column(ForeignKey("item.id"))
    batch_id: Mapped[int] = mapped_column(ForeignKey("batch.id"))
    qty: Mapped[int] = mapped_column(Integer)


class StockAdjustment(Base):
    __tablename__ = "stock_adjustment"
    id: Mapped[int] = mapped_column(primary_key=True)
    adjustment_no: Mapped[str] = mapped_column(String(30), unique=True)
    batch_id: Mapped[int] = mapped_column(ForeignKey("batch.id"), index=True)
    store_id: Mapped[int] = mapped_column(ForeignKey("store.id"))
    system_qty: Mapped[int] = mapped_column(Integer)
    physical_qty: Mapped[int] = mapped_column(Integer)
    delta: Mapped[int] = mapped_column(Integer)
    reason: Mapped[str] = mapped_column(String(30))  # AUDIT | DAMAGE | EXPIRY_WRITEOFF | OTHER
    note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = now_col()
