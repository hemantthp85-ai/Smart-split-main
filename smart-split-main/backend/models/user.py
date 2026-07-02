"""
models/user.py
Pydantic v2 schemas for user-related request/response bodies.
"""
from __future__ import annotations
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field


class UserCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=64)
    phone: str = Field(..., min_length=10, max_length=15)
    upi_id: str = Field(..., min_length=3, max_length=50)


class UserRegisterRequest(UserCreate):
    pass


class UserLoginRequest(BaseModel):
    name: str = Field(..., min_length=1)
    phone: str = Field(..., min_length=10, max_length=15)


class UpdateUPIRequest(BaseModel):
    upi_id: str = Field(..., min_length=3, max_length=50)


class UserResponse(BaseModel):
    id: str
    name: str
    phone: str
    upi_id: str
    created_at: Optional[datetime] = None

    model_config = {"from_attributes": True}


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class UserRef(BaseModel):
    """Lightweight user reference embedded in other documents."""
    userId: str
    name: str
    upi_id: Optional[str] = None
    phone: Optional[str] = None


class FCMTokenRequest(BaseModel):
    fcm_token: str
