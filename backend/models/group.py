"""
models/group.py
Pydantic v2 schemas for group-related request/response bodies.
"""
from __future__ import annotations
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field

from models.user import UserRef


class CreateGroupRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    members: list[UserRef] = Field(default_factory=list)
    budget: Optional[float] = None


class JoinGroupRequest(BaseModel):
    invite_code: str = Field(..., min_length=6, max_length=6)


class GroupResponse(BaseModel):
    id: str
    name: str
    invite_code: str
    members: list[UserRef]
    created_by: str
    created_at: Optional[datetime] = None
    budget: Optional[float] = None

    model_config = {"from_attributes": True}


class GroupListItem(BaseModel):
    """Group summary with user's net balance — used in the groups listing."""
    id: str
    name: str
    invite_code: str
    members: list[UserRef]
    member_count: int
    created_at: Optional[datetime] = None
    user_net_balance: float = 0.0  # positive = owed, negative = owes
    budget: Optional[float] = None


class BalanceEntry(BaseModel):
    """One simplified debt transaction returned by /groups/{id}/balances."""
    from_user: UserRef
    to_user: UserRef
    amount: float
    upi_link: str
    status: str = "pending"
    created_at: Optional[str] = None
    days_pending: int = 0


class ActivityItem(BaseModel):
    """Single item in the group activity feed."""
    id: str
    type: str              # "expense" | "settlement"
    description: str
    actor_name: str
    amount: float
    timestamp: Optional[datetime] = None
