"""
core/dependencies.py
FastAPI dependency: extract and validate JWT, return current user from Firestore.
"""
from __future__ import annotations
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from core.security import verify_token
from firebase.firebase_init import get_db

bearer_scheme = HTTPBearer(auto_error=True)


async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
) -> dict:
    """
    Extracts Bearer token → verifies JWT → fetches user from Firestore.

    Returns:
        User document dict from Firestore (includes 'id', 'name', 'phone', etc.)

    Raises:
        HTTPException 401 if token is missing / invalid.
        HTTPException 404 if the user no longer exists in Firestore.
    """
    token = credentials.credentials
    payload = verify_token(token)

    user_id: str = payload.get("sub")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token payload",
        )

    db = get_db()
    user_doc = db.collection("users").document(user_id).get()

    if not user_doc.exists:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account no longer exists. Please login or register again.",
        )

    return {**user_doc.to_dict(), "id": user_doc.id}
