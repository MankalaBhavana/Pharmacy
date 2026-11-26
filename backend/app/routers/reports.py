from datetime import date

from fastapi import APIRouter, Depends, Query
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.db import get_session
from app.services import reports

router = APIRouter(tags=["reports"])


@router.get("/dashboard")
def dashboard(s: Session = Depends(get_session)):
    return reports.dashboard(s)


@router.get("/profit-analysis")
def profit_analysis(range_type: str = "mtd", from_date: date | None = None, to_date: date | None = None,
                    s: Session = Depends(get_session)):
    return reports.profit_analysis(s, range_type=range_type, from_date=from_date, to_date=to_date)


@router.get("/reports/{name}")
def report(name: str, format: str = Query("json", pattern="^(json|csv|pdf)$"), from_date: date | None = None,
           to_date: date | None = None, days: int | None = None, s: Session = Depends(get_session)):
    rep = reports.run_report(s, name, from_date=from_date, to_date=to_date, days=days)
    if format == "csv":
        return Response(reports.to_csv(rep), media_type="text/csv; charset=utf-8",
                        headers={"Content-Disposition": f'attachment; filename="{name}.csv"'})
    if format == "pdf":
        return Response(reports.to_pdf(rep), media_type="application/pdf",
                        headers={"Content-Disposition": f'attachment; filename="{name}.pdf"'})
    return rep
