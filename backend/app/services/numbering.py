from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.base import DOC_SEQUENCES


def next_doc_no(s: Session, kind: str, width: int = 6) -> str:
    n = s.scalar(select(DOC_SEQUENCES[kind].next_value()))
    return f"{kind}-{date.today().year}-{n:0{width}d}"
