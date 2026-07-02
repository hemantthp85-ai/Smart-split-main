"""
models/recurring.py
Pydantic v2 schemas for recurring expense request/response bodies.
"""
from __future__ import annotations
from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, Field

from models.user import UserRef
from models.expense import SplitEntry, CATEGORIES, SPLIT_TYPES

FREQUENCIES = Literal["daily", "weekly", "monthly", "custom"]


class CreateRecurringRequest(BaseModel):
    group_id: str
    description: str = Field(..., min_length=1, max_length=200)
    amount: float = Field(..., gt=0)
    category: CATEGORIES = "Other"
    paid_by: UserRef
    split_type: SPLIT_TYPES = "equal"
    splits: list[SplitEntry]
    frequency: FREQUENCIES = "monthly"
    status: Literal["active", "paused", "deleted"] = "active"
    start_date: Optional[datetime] = None
    end_date: Optional[datetime] = None
    custom_days: Optional[int] = None


class RecurringResponse(BaseModel):
    id: str
    group_id: str
    description: str
    amount: float
    category: str
    paid_by: UserRef
    split_type: str
    splits: list[SplitEntry]
    frequency: str
    status: str = "active"
    next_due: Optional[datetime] = None
    start_date: Optional[datetime] = None
    end_date: Optional[datetime] = None
    custom_days: Optional[int] = None
    last_triggered: Optional[datetime] = None
    created_at: Optional[datetime] = None
    triggered_today: Optional[bool] = False

    model_config = {"from_attributes": True}


class UpdateRecurringRequest(BaseModel):
    description: Optional[str] = None
    amount: Optional[float] = None
    category: Optional[CATEGORIES] = None
    paid_by: Optional[UserRef] = None
    split_type: Optional[SPLIT_TYPES] = None
    splits: Optional[list[SplitEntry]] = None
    frequency: Optional[FREQUENCIES] = None
    status: Optional[Literal["active", "paused", "deleted"]] = None
    next_due: Optional[datetime] = None
    end_date: Optional[datetime] = None
    custom_days: Optional[int] = None

