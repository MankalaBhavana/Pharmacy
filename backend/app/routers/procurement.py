from fastapi import APIRouter, Depends, File, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_session
from app.errors import NotFound, ValidationFailed
from app.models import GRN, PurchaseOrder, PurchaseRequisition, PurchaseReturn
from app.schemas.procurement import (
    ExtractOut, GRNIn, GRNOut, POIn, POOut, PRetIn, PRetOut, PRIn, PROut,
)
from app.services import import_parser, procurement

router = APIRouter(tags=["procurement"])
MAX_UPLOAD = 10 * 1024 * 1024


@router.post("/requisitions", response_model=PROut, status_code=201)
def create_pr(body: PRIn, s: Session = Depends(get_session)):
    return procurement.create_pr(s, body.store_id, [l.model_dump() for l in body.lines], body.requested_by, body.notes)


@router.get("/requisitions", response_model=list[PROut])
def list_pr(s: Session = Depends(get_session)):
    return s.scalars(select(PurchaseRequisition).order_by(PurchaseRequisition.id.desc()).limit(100)).all()


@router.post("/purchase-orders", response_model=POOut, status_code=201)
def create_po(body: POIn, s: Session = Depends(get_session)):
    return procurement.create_po(s, body.vendor_id, body.store_id, [l.model_dump(exclude_none=True) for l in body.lines],
                                 body.pr_id, body.expected_date)


@router.get("/purchase-orders", response_model=list[POOut])
def list_po(s: Session = Depends(get_session)):
    return s.scalars(select(PurchaseOrder).order_by(PurchaseOrder.id.desc()).limit(100)).all()


@router.post("/grn", response_model=GRNOut, status_code=201)
def create_grn(body: GRNIn, s: Session = Depends(get_session)):
    return procurement.create_grn(
        s, vendor_id=body.vendor_id, store_id=body.store_id, invoice_no=body.invoice_no, invoice_date=body.invoice_date,
        freight=body.freight, po_id=body.po_id, source=body.source,
        lines=[l.model_dump(exclude_none=True) for l in body.lines])


@router.get("/grn", response_model=list[GRNOut])
def list_grn(s: Session = Depends(get_session)):
    return s.scalars(select(GRN).order_by(GRN.id.desc()).limit(100)).all()


@router.get("/grn/{grn_id}", response_model=GRNOut)
def get_grn(grn_id: int, s: Session = Depends(get_session)):
    g = s.get(GRN, grn_id)
    if not g:
        raise NotFound("GRN not found")
    return g


@router.post("/grn/extract", response_model=ExtractOut)
async def extract_invoice(file: UploadFile = File(...), s: Session = Depends(get_session)):
    """CSV / text / PDF / image → draft GRN lines. Columns are auto-detected; nothing is saved."""
    data = await file.read()
    if len(data) > MAX_UPLOAD:
        raise ValidationFailed("File too large (10 MB max)")
    lines, source = import_parser.extract_lines(s, file.filename or "upload", data)
    return ExtractOut(source=source, filename=file.filename or "upload", lines=lines)


@router.post("/purchase-returns", response_model=PRetOut, status_code=201)
def create_purchase_return(body: PRetIn, s: Session = Depends(get_session)):
    return procurement.create_purchase_return(
        s, body.vendor_id, body.store_id, [l.model_dump(exclude_none=True) for l in body.lines], body.grn_id, body.reason)


@router.get("/purchase-returns", response_model=list[PRetOut])
def list_purchase_returns(s: Session = Depends(get_session)):
    return s.scalars(select(PurchaseReturn).order_by(PurchaseReturn.id.desc()).limit(100)).all()
