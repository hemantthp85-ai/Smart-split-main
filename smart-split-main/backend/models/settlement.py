"""
models/settlement.py
Pydantic v2 schemas for settlement-related request/response bodies.
"""
from __future__ import annotations
from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, Field

from models.user import UserRef


class CreateSettlementRequest(BaseModel):
    group_id: str
    from_user: UserRef
    to_user: UserRef
    amount: float = Field(..., gt=0)


class SettlementResponse(BaseModel):
    id: str
    group_id: str
    from_user: UserRef
    to_user: UserRef
    amount: float
    upi_link: str
    status: Literal["pending", "completed"] = "pending"
    created_at: Optional[datetime] = None
    settled_at: Optional[datetime] = None

    model_config = {"from_attributes": True}
