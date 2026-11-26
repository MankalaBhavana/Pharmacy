from decimal import Decimal

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_session
from app.errors import NotFound
from app.models import Item, Prescription, PrescriptionLine, Sale, WardIndent
from app.schemas.sales import (
    CheckIn, FulfilIn, FulfilOut, IndentIn, IndentOut, IPDispenseIn, OPSaleIn, RxIn, RxOut, SaleOut, SaleResult,
    SaleReturnIn, SaleReturnOut,
)
from app.services import compliance, sales
from app.services.numbering import next_doc_no

router = APIRouter(tags=["dispensing"])


def _lines(body_lines):
    return [sales.LineReq(l.item_id, l.qty, Decimal(l.discount_pct), l.batch_id) for l in body_lines]


def _pays(ps):
    return [p.model_dump() for p in ps]


# ---- prescriptions ----
@router.post("/prescriptions", response_model=RxOut, status_code=201)
def create_rx(body: RxIn, s: Session = Depends(get_session)):
    rx = Prescription(rx_no=next_doc_no(s, "RX"), patient_id=body.patient_id, doctor_name=body.doctor_name)
    for l in body.lines:
        rx.lines.append(PrescriptionLine(**l.model_dump()))
    s.add(rx)
    s.flush()
    return rx


@router.get("/prescriptions", response_model=list[RxOut])
def list_rx(patient_id: int | None = None, status: str | None = "OPEN", s: Session = Depends(get_session)):
    stmt = select(Prescription).order_by(Prescription.id.desc()).limit(100)
    if patient_id:
        stmt = stmt.where(Prescription.patient_id == patient_id)
    if status:
        stmt = stmt.where(Prescription.status == status)
    return s.scalars(stmt).all()


# ---- compliance ----
@router.post("/compliance/check")
def check(body: CheckIn, s: Session = Depends(get_session)):
    items = list(s.scalars(select(Item).where(Item.id.in_(body.item_ids))))
    return {"warnings": compliance.check_warnings(s, items, body.patient_id)}


# ---- OP / OTC ----
@router.post("/op/dispense", response_model=SaleResult, status_code=201)
def op_dispense(body: OPSaleIn, s: Session = Depends(get_session)):
    sale, warnings = sales.create_sale(
        s, sale_type=body.sale_type, store_id=body.store_id, lines=_lines(body.lines), patient_id=body.patient_id,
        prescription_id=body.prescription_id, customer_name=body.customer_name, doctor_name=body.doctor_name,
        bill_discount_pct=body.bill_discount_pct, bill_discount_amount=body.bill_discount_amount,
        payments=_pays(body.payments), acknowledge_warnings=body.acknowledge_warnings)
    return SaleResult(sale=SaleOut.model_validate(sale), warnings=warnings)


@router.post("/op/returns", response_model=SaleReturnOut, status_code=201)
def op_return(body: SaleReturnIn, s: Session = Depends(get_session)):
    return sales.create_sale_return(s, body.sale_id, [l.model_dump() for l in body.lines], body.refund_mode, body.reason,
                                    expect_types=("OP", "OTC"))


# ---- IP ----
@router.post("/ip/dispense", response_model=SaleResult, status_code=201)
def ip_dispense(body: IPDispenseIn, s: Session = Depends(get_session)):
    sale, warnings = sales.ip_dispense(
        s, admission_id=body.admission_id, store_id=body.store_id, lines=_lines(body.lines), charge_to=body.charge_to,
        payments=_pays(body.payments), doctor_name=body.doctor_name, acknowledge_warnings=body.acknowledge_warnings,
        bill_discount_pct=body.bill_discount_pct)
    return SaleResult(sale=SaleOut.model_validate(sale), warnings=warnings)


@router.post("/ip/returns", response_model=SaleReturnOut, status_code=201)
def ip_return(body: SaleReturnIn, s: Session = Depends(get_session)):
    return sales.create_sale_return(s, body.sale_id, [l.model_dump() for l in body.lines], body.refund_mode, body.reason,
                                    expect_types=("IP",))


@router.post("/indents", response_model=IndentOut, status_code=201)
def create_indent(body: IndentIn, s: Session = Depends(get_session)):
    return sales.create_indent(s, body.admission_id, [l.model_dump() for l in body.lines], body.requested_by)


@router.get("/indents", response_model=list[IndentOut])
def list_indents(status: str | None = None, s: Session = Depends(get_session)):
    stmt = select(WardIndent).order_by(WardIndent.id.desc()).limit(200)
    if status == "OPEN":
        stmt = stmt.where(WardIndent.status.in_(["PENDING", "PARTIAL"]))
    elif status:
        stmt = stmt.where(WardIndent.status == status)
    return s.scalars(stmt).all()


@router.post("/indents/{indent_id}/fulfil", response_model=FulfilOut)
def fulfil(indent_id: int, body: FulfilIn, s: Session = Depends(get_session)):
    sale, ind, warnings = sales.fulfil_indent(
        s, indent_id, body.store_id, body.charge_to, _pays(body.payments), body.allow_partial, body.acknowledge_warnings)
    return FulfilOut(sale=SaleOut.model_validate(sale), indent=IndentOut.model_validate(ind), warnings=warnings)


# ---- sales lookup ----
@router.get("/sales", response_model=list[SaleOut])
def list_sales(invoice_no: str | None = None, sale_type: str | None = None, admission_id: int | None = None,
               limit: int = 50, s: Session = Depends(get_session)):
    stmt = select(Sale).order_by(Sale.id.desc()).limit(limit)
    if invoice_no:
        stmt = stmt.where(Sale.invoice_no.ilike(f"%{invoice_no}%"))
    if sale_type:
        stmt = stmt.where(Sale.sale_type == sale_type)
    if admission_id:
        stmt = stmt.where(Sale.admission_id == admission_id)
    return s.scalars(stmt).all()


@router.get("/sales/{sale_id}", response_model=SaleOut)
def get_sale(sale_id: int, s: Session = Depends(get_session)):
    sale = s.get(Sale, sale_id)
    if not sale:
        raise NotFound("Sale not found")
    return sale

