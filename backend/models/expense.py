"""
models/expense.py
Pydantic v2 schemas for expense-related request/response bodies.
"""
import datetime as dt
from typing import Literal, Optional, Union
from pydantic import BaseModel, Field, model_validator

from models.user import UserRef

CATEGORIES = Literal["Food", "Travel", "Rent", "Utilities", "Entertainment", "Other"]
SPLIT_TYPES = Literal["equal", "percentage", "exact", "shares"]


class SplitEntry(BaseModel):
    userId: str
    name: str
    amount: float = Field(..., ge=0)


def _today() -> dt.date:
    return dt.date.today()


class CreateExpenseRequest(BaseModel):
    group_id: str
    description: str = Field(..., min_length=1, max_length=200)
    amount: float = Field(..., gt=0)
    category: CATEGORIES = "Other"
    paid_by: UserRef
    split_type: SPLIT_TYPES = "equal"
    splits: list[SplitEntry]
    date: dt.date = Field(default_factory=_today)

    @model_validator(mode="after")
    def validate_splits_sum(self) -> "CreateExpenseRequest":
        total = sum(s.amount for s in self.splits)
        if abs(total - self.amount) > 1.0:
            raise ValueError(
                f"Splits sum ({total:.2f}) does not match expense amount ({self.amount:.2f}). "
                "Tolerance is +/-Rs.1."
            )
        return self


class ExpenseResponse(BaseModel):
    id: str
    group_id: str
    description: str
    amount: float
    category: str
    paid_by: UserRef
    split_type: str
    splits: list[SplitEntry]
    date: Union[dt.date, str]
    created_at: Optional[dt.datetime] = None
    reactions: Optional[dict[str, list[str]]] = None

    model_config = {"from_attributes": True}
