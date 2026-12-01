from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db import get_session
from app.errors import Conflict, NotFound
from app.models import Admission, Batch, Item, Patient, StockBalance, Store, Vendor
from app.schemas.master import (
    AdmissionIn, AdmissionOut, ItemIn, ItemLookup, ItemOut, PatientIn, PatientOut, StoreIn, StoreOut, VendorIn,
    VendorOut,
)
from datetime import date

from app.services.numbering import next_doc_no

router = APIRouter(tags=["master"])


def _save(s: Session, obj, what: str):
    s.add(obj)
    try:
        s.flush()
    except IntegrityError as e:
        s.rollback()
        raise Conflict(f"{what} already exists or violates a constraint") from e
    return obj


# ---- items ----
@router.get("/items", response_model=list[ItemOut])
def list_items(q: str | None = None, active_only: bool = False, limit: int = Query(500, le=2000),
               s: Session = Depends(get_session)):
    stmt = select(Item).order_by(Item.brand_name).limit(limit)
    if q:
        like = f"%{q}%"
        stmt = stmt.where(or_(Item.brand_name.ilike(like), Item.generic_name.ilike(like), Item.code.ilike(like)))
    if active_only:
        stmt = stmt.where(Item.is_active.is_(True))
    return s.scalars(stmt).all()


@router.post("/items", response_model=ItemOut, status_code=201)
def create_item(body: ItemIn, s: Session = Depends(get_session)):
    data = body.model_dump()
    data["code"] = data["code"] or next_doc_no(s, "ITM", 5).replace("ITM-", "ITM")
    return _save(s, Item(**data), "Item code")


@router.put("/items/{item_id}", response_model=ItemOut)
def update_item(item_id: int, body: ItemIn, s: Session = Depends(get_session)):
    it = s.get(Item, item_id)
    if not it:
        raise NotFound("Item not found")
    for k, v in body.model_dump(exclude={"code"}).items():
        setattr(it, k, v)
    s.flush()
    return it


@router.delete("/items/{item_id}", status_code=204)
def delete_item(item_id: int, s: Session = Depends(get_session)):
    it = s.get(Item, item_id)
    if not it:
        raise NotFound("Item not found")
    has_batches = s.scalar(select(func.count(Batch.id)).where(Batch.item_id == item_id))
    if has_batches:
        it.is_active = False
        s.flush()
        return
    s.delete(it)
    s.flush()


@router.get("/items/lookup", response_model=list[ItemLookup])
def lookup_items(q: str = "", store_id: int | None = None, s: Session = Depends(get_session)):
    """POS search: matches brand/generic/code and returns usable (non-expired) stock + next-FEFO MRP."""
    like = f"%{q}%"
    items = s.scalars(select(Item).where(Item.is_active.is_(True),
                                         or_(Item.brand_name.ilike(like), Item.generic_name.ilike(like), Item.code.ilike(like)))
                      .order_by(Item.brand_name).limit(30)).all()
    return [_with_stock(s, it, store_id) for it in items]


def _with_stock(s: Session, it: Item, store_id: int | None) -> ItemLookup:
    stmt = (select(Batch.mrp, StockBalance.quantity).join(StockBalance, StockBalance.batch_id == Batch.id)
            .where(Batch.item_id == it.id, StockBalance.quantity > 0, Batch.expiry_date >= date.today())
            .order_by(Batch.expiry_date, Batch.id))
    if store_id:
        stmt = stmt.where(StockBalance.store_id == store_id)
    rows = s.execute(stmt).all()
    out = ItemLookup.model_validate(it)
    out.available = sum(q for _, q in rows)
    out.next_mrp = rows[0][0] if rows else it.default_mrp
    return out


@router.get("/items/{item_id}/alternates", response_model=list[ItemLookup])
def alternates(item_id: int, store_id: int | None = None, s: Session = Depends(get_session)):
    """Alternate brands: same generic name, strength and dosage form."""
    it = s.get(Item, item_id)
    if not it:
        raise NotFound("Item not found")
    alts = s.scalars(select(Item).where(
        func.lower(Item.generic_name) == it.generic_name.lower(), Item.strength == it.strength,
        Item.dosage_form == it.dosage_form, Item.id != it.id, Item.is_active.is_(True))).all()
    return [_with_stock(s, a, store_id) for a in alts]


# ---- vendors / stores ----
@router.get("/vendors", response_model=list[VendorOut])
def list_vendors(s: Session = Depends(get_session)):
    return s.scalars(select(Vendor).order_by(Vendor.name)).all()


@router.post("/vendors", response_model=VendorOut, status_code=201)
def create_vendor(body: VendorIn, s: Session = Depends(get_session)):
    return _save(s, Vendor(**body.model_dump()), "Vendor")


@router.put("/vendors/{vendor_id}", response_model=VendorOut)
def update_vendor(vendor_id: int, body: VendorIn, s: Session = Depends(get_session)):
    v = s.get(Vendor, vendor_id)
    if not v:
        raise NotFound("Vendor not found")
    for k, val in body.model_dump().items():
        setattr(v, k, val)
    s.flush()
    return v


@router.get("/stores", response_model=list[StoreOut])
def list_stores(s: Session = Depends(get_session)):
    return s.scalars(select(Store).order_by(Store.id)).all()


@router.post("/stores", response_model=StoreOut, status_code=201)
def create_store(body: StoreIn, s: Session = Depends(get_session)):
    return _save(s, Store(**body.model_dump()), "Store")


@router.put("/stores/{store_id}", response_model=StoreOut)
def update_store(store_id: int, body: StoreIn, s: Session = Depends(get_session)):
    st = s.get(Store, store_id)
    if not st:
        raise NotFound("Store not found")
    for k, val in body.model_dump().items():
        setattr(st, k, val)
    return _save(s, st, "Store")


@router.delete("/stores/{store_id}", status_code=204)
def delete_store(store_id: int, s: Session = Depends(get_session)):
    st = s.get(Store, store_id)
    if not st:
        raise NotFound("Store not found")
    if s.scalar(select(StockBalance).where(StockBalance.store_id == store_id).limit(1)):
        raise ValidationFailed("Cannot delete store/rack that has stock balances")
    s.delete(st)
    try:
        s.flush()
    except IntegrityError as e:
        raise ValidationFailed("Cannot delete store/rack because it is referenced by existing records") from e


# ---- patients / admissions ----
@router.get("/patients", response_model=list[PatientOut])
def list_patients(q: str | None = None, s: Session = Depends(get_session)):
    stmt = select(Patient).order_by(Patient.id.desc()).limit(100)
    if q:
        stmt = stmt.where(or_(Patient.name.ilike(f"%{q}%"), Patient.uhid.ilike(f"%{q}%"), Patient.phone.ilike(f"%{q}%")))
    return s.scalars(stmt).all()


@router.post("/patients", response_model=PatientOut, status_code=201)
def create_patient(body: PatientIn, s: Session = Depends(get_session)):
    return _save(s, Patient(uhid=next_doc_no(s, "UHID", 6), **body.model_dump()), "Patient")


@router.get("/admissions", response_model=list[AdmissionOut])
def list_admissions(active_only: bool = True, s: Session = Depends(get_session)):
    stmt = select(Admission, Patient.name).join(Patient, Patient.id == Admission.patient_id).order_by(Admission.id.desc()).limit(200)
    if active_only:
        stmt = stmt.where(Admission.status == "ADMITTED")
    out = []
    for adm, name in s.execute(stmt):
        o = AdmissionOut.model_validate(adm)
        o.patient_name = name
        out.append(o)
    return out


@router.post("/admissions", response_model=AdmissionOut, status_code=201)
def admit(body: AdmissionIn, s: Session = Depends(get_session)):
    p = s.get(Patient, body.patient_id)
    if not p:
        raise NotFound("Patient not found")
    adm = _save(s, Admission(admission_no=next_doc_no(s, "ADM", 6), **body.model_dump()), "Admission")
    o = AdmissionOut.model_validate(adm)
    o.patient_name = p.name
    return o
