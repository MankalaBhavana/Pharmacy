"""OP / OTC / IP dispensing, billing maths and sales returns (all inside the caller's transaction)."""
from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.errors import Conflict, NotFound, ValidationFailed
from app.models import (
    Admission, IPCharge, Item, Patient, Payment, Prescription, Sale, SaleLine, SaleReturn,
    SaleReturnLine, ScheduleRegister, Store, WardIndent,
)
from app.services import compliance, inventory
from app.services.numbering import next_doc_no

D = Decimal
ZERO = D("0")


def q2(x) -> Decimal:
    return D(x).quantize(D("0.01"), ROUND_HALF_UP)


@dataclass
class LineReq:
    item_id: int
    qty: int
    discount_pct: Decimal = ZERO
    batch_id: int | None = None


def _split_tax(net: Decimal, gst: Decimal) -> tuple[Decimal, Decimal]:
    """MRP is GST-inclusive: split a net amount into (taxable, tax)."""
    taxable = q2(net / (1 + gst / 100))
    return taxable, q2(net - taxable)


def create_sale(
    s: Session, *, sale_type: str, store_id: int, lines: list[LineReq],
    patient_id: int | None = None, admission_id: int | None = None, prescription_id: int | None = None,
    indent_id: int | None = None, customer_name: str | None = None, doctor_name: str | None = None,
    bill_discount_pct=ZERO, bill_discount_amount=ZERO, payments: list[dict] | None = None,
    charge_to: str = "PAID", acknowledge_warnings: bool = False,
) -> tuple[Sale, list[dict]]:
    if not lines:
        raise ValidationFailed("No items to dispense")
    if s.get(Store, store_id) is None:
        raise NotFound(f"Store {store_id} not found")
    patient = s.get(Patient, patient_id) if patient_id else None
    if patient_id and not patient:
        raise NotFound("Patient not found")
    rx = None
    if prescription_id:
        rx = s.get(Prescription, prescription_id)
        if rx is None:
            raise NotFound("Prescription not found")
        if rx.status == "DISPENSED":
            raise Conflict(f"Prescription {rx.rx_no} was already dispensed")
        doctor_name = doctor_name or rx.doctor_name
        patient_id = patient_id or rx.patient_id
        patient = patient or s.get(Patient, patient_id)

    items = {i.id: i for i in s.scalars(select(Item).where(Item.id.in_({l.item_id for l in lines})))}
    missing = {l.item_id for l in lines} - items.keys()
    if missing:
        raise NotFound(f"Item(s) not found: {sorted(missing)}")
    for it in items.values():
        if not it.is_active:
            raise ValidationFailed(f"{it.brand_name} is inactive")
    customer_name = customer_name or (patient.name if patient else None)

    compliance.enforce_schedule_rules(list(items.values()), patient_id, customer_name, doctor_name, prescription_id)
    warnings = compliance.check_warnings(s, list(items.values()), patient_id, check_recent=sale_type != "IP")
    if warnings and not acknowledge_warnings:
        raise compliance.ComplianceBlock("Clinical warnings must be acknowledged", warnings=warnings)

    sale = Sale(
        invoice_no=next_doc_no(s, "INV"), sale_type=sale_type, store_id=store_id, patient_id=patient_id,
        admission_id=admission_id, prescription_id=prescription_id, indent_id=indent_id,
        customer_name=customer_name, doctor_name=doctor_name, charge_to=charge_to,
    )
    s.add(sale)
    s.flush()
    mtype = "IP_SALE" if sale_type == "IP" else "OP_SALE"

    # FEFO allocation in item order (lock order); one SaleLine per batch actually used
    raw: list[dict] = []
    for l in sorted(lines, key=lambda x: x.item_id):
        if l.qty <= 0:
            raise ValidationFailed("Quantity must be positive")
        if not (ZERO <= D(l.discount_pct) <= 100):
            raise ValidationFailed("Item discount must be 0-100%")
        for batch, taken in inventory.issue_fefo(s, l.item_id, store_id, l.qty, mtype, "SALE", sale.id, batch_id=l.batch_id):
            gross = D(batch.mrp) * taken
            line_disc = q2(gross * D(l.discount_pct) / 100)
            raw.append({"item": items[l.item_id], "batch": batch, "qty": taken, "gross": gross, "disc": line_disc})

    subtotal = sum((r["gross"] for r in raw), ZERO)
    after_line = sum((r["gross"] - r["disc"] for r in raw), ZERO)
    bill_disc = q2(after_line * D(bill_discount_pct) / 100) if D(bill_discount_pct) else q2(bill_discount_amount)
    if bill_disc > after_line:
        raise ValidationFailed("Bill discount exceeds bill value")
    remaining_disc = bill_disc
    total = ZERO
    tax_total = taxable_total = ZERO
    for idx, r in enumerate(raw):
        base = r["gross"] - r["disc"]
        share = remaining_disc if idx == len(raw) - 1 else q2(bill_disc * base / after_line) if after_line else ZERO
        share = min(share, remaining_disc)
        remaining_disc -= share
        net = q2(base - share)
        taxable, tax = _split_tax(net, D(r["item"].gst_rate))
        total += net
        tax_total += tax
        taxable_total += taxable
        sale.lines.append(SaleLine(
            item_id=r["item"].id, batch_id=r["batch"].id, store_id=store_id, qty=r["qty"], mrp=r["batch"].mrp,
            discount_amount=q2(r["disc"] + share), net_amount=net, taxable_amount=taxable, tax_amount=tax,
            gst_rate=r["item"].gst_rate,
        ))
        if r["item"].schedule in compliance.CONTROLLED:
            s.add(ScheduleRegister(
                sale_id=sale.id, item_id=r["item"].id, batch_id=r["batch"].id, schedule=r["item"].schedule,
                qty=r["qty"], patient_name=customer_name, patient_id=patient_id, doctor_name=doctor_name,
            ))
    net_amount = total.quantize(D("1"), ROUND_HALF_UP)  # round to whole rupee
    sale.subtotal, sale.discount_total = q2(subtotal), q2(subtotal - total)
    sale.taxable_amount, sale.tax_total = q2(taxable_total), q2(tax_total)
    sale.round_off, sale.net_amount = q2(net_amount - total), q2(net_amount)

    if charge_to == "IPD":
        if not admission_id:
            raise ValidationFailed("IPD billing needs an admission")
        s.add(IPCharge(admission_id=admission_id, sale_id=sale.id, kind="PHARMACY", amount=sale.net_amount))
    else:
        pay_total = sum((q2(p["amount"]) for p in (payments or [])), ZERO)
        if pay_total != sale.net_amount:
            raise ValidationFailed(f"Payments ({pay_total}) must equal net amount ({sale.net_amount})",
                                   net_amount=float(sale.net_amount))
        for p in payments or []:
            s.add(Payment(sale_id=sale.id, mode=p["mode"], amount=q2(p["amount"]), reference=p.get("reference")))
    if rx:
        rx.status = "DISPENSED"
    s.flush()
    return sale, warnings


# ---------- IP ----------
def ip_dispense(s: Session, *, admission_id: int, store_id: int, lines: list[LineReq], charge_to: str = "IPD",
                payments=None, indent_id: int | None = None, doctor_name: str | None = None,
                acknowledge_warnings: bool = False, bill_discount_pct=ZERO) -> tuple[Sale, list[dict]]:
    adm = s.get(Admission, admission_id)
    if adm is None:
        raise NotFound("Admission not found")
    if adm.status != "ADMITTED":
        raise ValidationFailed("Patient is not currently admitted")
    return create_sale(
        s, sale_type="IP", store_id=store_id, lines=lines, patient_id=adm.patient_id, admission_id=admission_id,
        indent_id=indent_id, doctor_name=doctor_name or "IPD Consultant", payments=payments, charge_to=charge_to,
        acknowledge_warnings=acknowledge_warnings, bill_discount_pct=bill_discount_pct,
    )


def create_indent(s: Session, admission_id: int, lines: list[dict], requested_by: str | None = None) -> WardIndent:
    adm = s.get(Admission, admission_id)
    if adm is None:
        raise NotFound("Admission not found")
    if adm.status != "ADMITTED":
        raise ValidationFailed("Patient is not currently admitted")
    ind = WardIndent(indent_no=next_doc_no(s, "IND"), admission_id=admission_id, requested_by=requested_by)
    from app.models import WardIndentLine
    for ln in lines:
        if s.get(Item, ln["item_id"]) is None:
            raise NotFound(f"Item {ln['item_id']} not found")
        ind.lines.append(WardIndentLine(item_id=ln["item_id"], qty_requested=ln["qty"]))
    s.add(ind)
    s.flush()
    return ind


def fulfil_indent(s: Session, indent_id: int, store_id: int, charge_to: str = "IPD", payments=None,
                  allow_partial: bool = True, acknowledge_warnings: bool = False) -> tuple[Sale | None, WardIndent, list[dict]]:
    ind = s.scalars(select(WardIndent).where(WardIndent.id == indent_id).with_for_update()).first()
    if ind is None:
        raise NotFound("Indent not found")
    if ind.status == "FULFILLED":
        raise Conflict("Indent already fulfilled")
    reqs: list[LineReq] = []
    plan: list[tuple] = []
    for ln in ind.lines:
        pending = ln.qty_requested - ln.qty_issued
        if pending <= 0:
            continue
        usable, _ = inventory.available_qty(s, ln.item_id, store_id)
        give = min(pending, usable)
        if give < pending and not allow_partial:
            raise Conflict(f"Insufficient stock to fully issue item {ln.item_id}: need {pending}, have {usable}")
        if give > 0:
            reqs.append(LineReq(ln.item_id, give))
            plan.append((ln, give))
    if not reqs:
        raise Conflict("No stock available to issue against this indent")
    sale, warnings = ip_dispense(s, admission_id=ind.admission_id, store_id=store_id, lines=reqs, charge_to=charge_to,
                                 payments=payments, indent_id=ind.id, acknowledge_warnings=acknowledge_warnings)
    for ln, give in plan:
        ln.qty_issued += give
    ind.status = "FULFILLED" if all(l.qty_issued >= l.qty_requested for l in ind.lines) else "PARTIAL"
    s.flush()
    return sale, ind, warnings


# ---------- Returns ----------
def create_sale_return(s: Session, sale_id: int, lines: list[dict], refund_mode: str | None = None,
                       reason: str | None = None, expect_types: tuple[str, ...] | None = None) -> SaleReturn:
    sale = s.scalars(select(Sale).where(Sale.id == sale_id).with_for_update()).first()
    if sale is None:
        raise NotFound("Sale not found")
    if expect_types and sale.sale_type not in expect_types:
        raise ValidationFailed(f"Sale {sale.invoice_no} is {sale.sale_type}; expected {'/'.join(expect_types)}")
    if not lines:
        raise ValidationFailed("Select at least one line to return")
    ids = sorted({l["sale_line_id"] for l in lines})
    rows = {r.id: r for r in s.scalars(select(SaleLine).where(SaleLine.id.in_(ids)).order_by(SaleLine.id).with_for_update())}
    refund_mode = "IPD" if sale.charge_to == "IPD" else (refund_mode or "CASH")
    ret = SaleReturn(return_no=next_doc_no(s, "SRN"), sale_id=sale.id, sale_type=sale.sale_type,
                     refund_mode=refund_mode, total_refund=ZERO, reason=reason)
    s.add(ret)
    s.flush()
    total = ZERO
    for ln in sorted(lines, key=lambda l: l["sale_line_id"]):
        row = rows.get(ln["sale_line_id"])
        if row is None or row.sale_id != sale.id:
            raise NotFound(f"Sale line {ln['sale_line_id']} does not belong to {sale.invoice_no}")
        qty = int(ln["qty"])
        if qty <= 0:
            raise ValidationFailed("Return quantity must be positive")
        if row.returned_qty + qty > row.qty:
            raise Conflict(f"Cannot return {qty}: sold {row.qty}, already returned {row.returned_qty}")
        refund = q2(D(row.net_amount) * qty / row.qty)
        taxable, tax = _split_tax(refund, D(row.gst_rate))
        row.returned_qty += qty
        batch = inventory.require_batch(s, row.batch_id)
        inventory.add_stock(s, batch, row.store_id, qty, "SALE_RETURN", "SRN", ret.id)
        ret.lines.append(SaleReturnLine(sale_line_id=row.id, qty=qty, refund_amount=refund, taxable_amount=taxable, tax_amount=tax))
        total += refund
    ret.total_refund = q2(total)
    if sale.charge_to == "IPD" and sale.admission_id:
        s.add(IPCharge(admission_id=sale.admission_id, sale_id=sale.id, kind="RETURN", amount=-ret.total_refund))
    s.flush()
    s.refresh(sale)
    sale.status = "RETURNED" if all(l.returned_qty >= l.qty for l in sale.lines) else "PARTIALLY_RETURNED"
    s.flush()
    return ret
