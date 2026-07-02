"""
routers/auth.py
Authentication endpoints: register, login, me.
"""
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status

from core.dependencies import get_current_user
from core.security import create_access_token
from firebase.firebase_init import get_db
from models.user import AuthResponse, UserRegisterRequest, UserLoginRequest, UserResponse, UpdateUPIRequest, FCMTokenRequest
from utils.upi_helper import get_upi_id

router = APIRouter(prefix="/auth", tags=["Auth"])


def _user_response(doc_dict: dict, doc_id: str) -> UserResponse:
    """Convert a Firestore user dict → UserResponse."""
    return UserResponse(
        id=doc_id,
        name=doc_dict["name"],
        phone=doc_dict["phone"],
        upi_id=doc_dict.get("upi_id", get_upi_id(doc_dict["name"])),
        created_at=doc_dict.get("created_at"),
    )


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
async def register(body: UserRegisterRequest):
    """
    Register a new user with name + phone + upi_id.
    Returns JWT access token + user profile.
    Raises 409 if phone already registered.
    """
    import re
    db = get_db()
    phone = body.phone.strip()
    upi_id = body.upi_id.strip()

    if not re.match(r"^[a-zA-Z0-9._-]+@[a-zA-Z0-9]+$", upi_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid UPI ID format"
        )

    existing = (
        db.collection("users")
        .where("phone", "==", phone)
        .limit(1)
        .stream()
    )
    if any(True for _ in existing):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Phone number {phone} is already registered.",
        )

    user_id = str(uuid.uuid4())
    user_data = {
        "name": body.name.strip(),
        "phone": phone,
        "upi_id": upi_id,
        "created_at": datetime.now(timezone.utc),
    }
    db.collection("users").document(user_id).set(user_data)

    token = create_access_token({"sub": user_id})
    return AuthResponse(
        access_token=token,
        user=_user_response(user_data, user_id),
    )


@router.post("/login", response_model=AuthResponse)
async def login(body: UserLoginRequest):
    """
    Login with name + phone.
    Returns JWT access token + user profile.
    Raises 401 if phone not found or name doesn't match.
    """
    db = get_db()
    phone = body.phone.strip()

    docs = list(
        db.collection("users")
        .where("phone", "==", phone)
        .limit(1)
        .stream()
    )

    if not docs:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="No account found with that phone number.",
        )

    doc = docs[0]
    user_data = doc.to_dict()

    if user_data.get("name", "").strip().lower() != body.name.strip().lower():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Name does not match the registered account.",
        )

    token = create_access_token({"sub": doc.id})
    return AuthResponse(
        access_token=token,
        user=_user_response(user_data, doc.id),
    )


@router.get("/me", response_model=UserResponse)
async def me(current_user: dict = Depends(get_current_user)):
    """Returns the current authenticated user's profile."""
    return _user_response(current_user, current_user["id"])


@router.patch("/update-upi", response_model=UserResponse)
async def update_upi(
    body: UpdateUPIRequest,
    current_user: dict = Depends(get_current_user),
):
    """
    Updates the user's UPI ID. Validates format and updates all active group memberships.
    """
    import re
    upi_id = body.upi_id.strip()
    if not re.match(r"^[a-zA-Z0-9._-]+@[a-zA-Z0-9]+$", upi_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid UPI ID format"
        )

    db = get_db()
    uid = current_user["id"]

    db.collection("users").document(uid).update({"upi_id": upi_id})

    groups_ref = db.collection("groups").stream()
    for doc in groups_ref:
        group_data = doc.to_dict()
        members = group_data.get("members", [])
        updated = False
        for m in members:
            if m.get("userId") == uid:
                m["upi_id"] = upi_id
                updated = True
        if updated:
            db.collection("groups").document(doc.id).update({"members": members})

    current_user["upi_id"] = upi_id
    return _user_response(current_user, uid)


@router.post("/fcm-token", status_code=status.HTTP_200_OK)
async def save_fcm_token(
    body: FCMTokenRequest,
    current_user: dict = Depends(get_current_user),
):
    """
    Saves the user's FCM token in their Firestore document for push notifications.
    """
    db = get_db()
    uid = current_user["id"]
    db.collection("users").document(uid).update({"fcm_token": body.fcm_token})
    return {"status": "success", "message": "FCM token saved successfully"}
