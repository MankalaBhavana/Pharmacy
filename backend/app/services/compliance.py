from datetime import datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.errors import ComplianceBlock
from app.models import Item, Patient, Sale, SaleLine

CONTROLLED = {"H1", "X", "NARCOTIC"}


def enforce_schedule_rules(items: list[Item], patient_id, customer_name, doctor_name, prescription_id) -> None:
    """Hard rules (not overridable): prescription-only drugs need a prescriber."""
    for it in items:
        if it.schedule in {"H", "H1", "X", "NARCOTIC"} and not (doctor_name or prescription_id):
            raise ComplianceBlock(
                f"{it.brand_name} is Schedule {it.schedule}: prescriber (doctor/prescription) required",
                item_id=it.id,
            )
        if it.schedule in {"X", "NARCOTIC"} and not patient_id:
            raise ComplianceBlock(
                f"{it.brand_name} is Schedule {it.schedule}: a registered patient is required", item_id=it.id
            )
        if it.schedule in CONTROLLED and not (patient_id or customer_name):
            raise ComplianceBlock(f"{it.brand_name}: patient name required for the register", item_id=it.id)


def check_warnings(s: Session, items: list[Item], patient_id: int | None, check_recent: bool = True) -> list[dict]:
    """Soft warnings: allergy and duplicate therapy. Caller must acknowledge to proceed."""
    warnings: list[dict] = []
    patient = s.get(Patient, patient_id) if patient_id else None
    allergies = [a.strip().lower() for a in (patient.allergies if patient else []) if a and a.strip()]
    for it in items:
        hay = " ".join(filter(None, [it.generic_name, it.brand_name, it.allergy_class or ""])).lower()
        for a in allergies:
            if a in hay:
                warnings.append({"type": "ALLERGY", "item_id": it.id,
                                 "message": f"Patient is allergic to '{a}' — {it.brand_name} ({it.generic_name})"})
    seen: dict[str, Item] = {}
    for it in items:
        for key in {it.generic_name.strip().lower(), (it.therapeutic_class or "").strip().lower()} - {""}:
            if key in seen and seen[key].id != it.id:
                warnings.append({"type": "DUPLICATE_THERAPY", "item_id": it.id,
                                 "message": f"{it.brand_name} duplicates therapy of {seen[key].brand_name} ({key})"})
            seen.setdefault(key, it)
    if patient_id and check_recent:
        since = datetime.now().astimezone() - timedelta(days=2)
        recent = s.execute(
            select(Item.generic_name, Item.brand_name).join(SaleLine, SaleLine.item_id == Item.id)
            .join(Sale, Sale.id == SaleLine.sale_id)
            .where(Sale.patient_id == patient_id, Sale.sale_type != "IP", Sale.created_at >= since).distinct()
        ).all()
        recent_generics = {g.strip().lower(): b for g, b in recent}
        for it in items:
            g = it.generic_name.strip().lower()
            if g in recent_generics:
                warnings.append({"type": "DUPLICATE_THERAPY", "item_id": it.id,
                                 "message": f"{it.generic_name} was already dispensed to this patient in the last 2 days"})
    return warnings
