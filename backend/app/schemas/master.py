from decimal import Decimal

from app.schemas.common import ORM, BaseModel, Field, Money, Schedule, StoreType, date, datetime


class ItemIn(BaseModel):
    code: str | None = None
    generic_name: str = Field(min_length=1, max_length=200)
    brand_name: str = Field(min_length=1, max_length=200)
    dosage_form: str = "Tablet"
    strength: str = ""
    pack_size: int = Field(1, ge=1)
    hsn: str = "3004"
    gst_rate: Money = Field(Decimal(12), ge=0, le=28)
    reorder_level: int = Field(0, ge=0)
    schedule: Schedule = "OTC"
    therapeutic_class: str | None = None
    allergy_class: str | None = None
    default_mrp: Money = Field(Decimal(0), ge=0)
    is_active: bool = True


class ItemOut(ORM, ItemIn):
    id: int
    code: str


class ItemLookup(ItemOut):
    available: int = 0
    next_mrp: Money | None = None


class VendorIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    gstin: str | None = None
    phone: str | None = None
    address: str | None = None
    is_active: bool = True


class VendorOut(ORM, VendorIn):
    id: int


class StoreIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    store_type: StoreType
    location: str | None = None
    is_active: bool = True


class StoreOut(ORM, StoreIn):
    id: int


class PatientIn(BaseModel):
    name: str = Field(min_length=1)
    phone: str | None = None
    gender: str | None = None
    dob: date | None = None
    allergies: list[str] = []


class PatientOut(ORM, PatientIn):
    id: int
    uhid: str


class AdmissionIn(BaseModel):
    patient_id: int
    ward: str
    bed: str | None = None


class AdmissionOut(ORM):
    id: int
    admission_no: str
    patient_id: int
    ward: str
    bed: str | None
    status: str
    admitted_at: datetime
    patient_name: str | None = None
