from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import Boolean, Date, ForeignKey, Integer, Numeric, String, Text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, now_col

SCHEDULES = ("OTC", "H", "H1", "X", "NARCOTIC")
STORE_TYPES = ("MAIN", "OP_COUNTER", "IP_PHARMACY", "WARD")


class Item(Base):
    __tablename__ = "item"
    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(30), unique=True)
    generic_name: Mapped[str] = mapped_column(String(200), index=True)
    brand_name: Mapped[str] = mapped_column(String(200), index=True)
    dosage_form: Mapped[str] = mapped_column(String(50), default="Tablet")
    strength: Mapped[str] = mapped_column(String(50), default="")
    pack_size: Mapped[int] = mapped_column(Integer, default=1)
    hsn: Mapped[str] = mapped_column(String(10), default="3004")
    gst_rate: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=12)
    reorder_level: Mapped[int] = mapped_column(Integer, default=0)
    schedule: Mapped[str] = mapped_column(String(10), default="OTC")
    therapeutic_class: Mapped[str | None] = mapped_column(String(100))
    allergy_class: Mapped[str | None] = mapped_column(String(100))
    default_mrp: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=0)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = now_col()


class Vendor(Base):
    __tablename__ = "vendor"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200), unique=True)
    gstin: Mapped[str | None] = mapped_column(String(20))
    phone: Mapped[str | None] = mapped_column(String(30))
    address: Mapped[str | None] = mapped_column(Text)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class Store(Base):
    __tablename__ = "store"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100), unique=True)
    store_type: Mapped[str] = mapped_column(String(20))
    location: Mapped[str | None] = mapped_column(String(100))  # block / floor / rack / shelf
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class Patient(Base):
    __tablename__ = "patient"
    id: Mapped[int] = mapped_column(primary_key=True)
    uhid: Mapped[str] = mapped_column(String(30), unique=True)
    name: Mapped[str] = mapped_column(String(150), index=True)
    phone: Mapped[str | None] = mapped_column(String(30))
    gender: Mapped[str | None] = mapped_column(String(10))
    dob: Mapped[date | None] = mapped_column(Date)
    allergies: Mapped[list] = mapped_column(JSONB, default=list)
    created_at: Mapped[datetime] = now_col()


class Admission(Base):
    __tablename__ = "admission"
    id: Mapped[int] = mapped_column(primary_key=True)
    admission_no: Mapped[str] = mapped_column(String(30), unique=True)
    patient_id: Mapped[int] = mapped_column(ForeignKey("patient.id"), index=True)
    ward: Mapped[str] = mapped_column(String(50))
    bed: Mapped[str | None] = mapped_column(String(20))
    status: Mapped[str] = mapped_column(String(15), default="ADMITTED")  # ADMITTED | DISCHARGED
    admitted_at: Mapped[datetime] = now_col()
