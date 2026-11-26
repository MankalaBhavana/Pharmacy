from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, PlainSerializer

# Decimals travel as JSON numbers (not strings) so the SPA can do arithmetic on them.
Money = Annotated[Decimal, PlainSerializer(float, return_type=float, when_used="json")]
Schedule = Literal["OTC", "H", "H1", "X", "NARCOTIC"]
StoreType = Literal["MAIN", "OP_COUNTER", "IP_PHARMACY", "WARD"]
PayMode = Literal["CASH", "CARD", "UPI", "CREDIT"]


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


__all__ = ["BaseModel", "Field", "Money", "Schedule", "StoreType", "PayMode", "ORM", "date", "datetime", "Decimal", "Literal"]
