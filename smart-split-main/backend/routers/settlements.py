"""
routers/settlements.py
Settlement (debt payoff) endpoints.
"""
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status

from core.dependencies import get_current_user
from firebase.firebase_init import get_db
from models.settlement import CreateSettlementRequest, SettlementResponse
from utils.upi_helper import generate_upi_link

router = APIRouter(prefix="/settlements", tags=["Settlements"])


def _doc_to_settlement(doc) -> dict:
    d = doc.to_dict()
    d["id"] = doc.id
    return d


@router.post("/", response_model=SettlementResponse, status_code=status.HTTP_201_CREATED)
async def create_settlement(
    body: CreateSettlementRequest,
    current_user: dict = Depends(get_current_user),
):
    """
    Creates a pending settlement and generates a UPI deep-link.
    The settlement is marked 'pending' until PATCH /confirm is called.
    """
    db = get_db()

    if not db.collection("groups").document(body.group_id).get().exists:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Group not found.")

    to_user_doc = db.collection("users").document(body.to_user.userId).get()
    if to_user_doc.exists:
        upi_id = to_user_doc.to_dict().get("upi_id") or body.to_user.upi_id
    else:
        upi_id = body.to_user.upi_id or f"{body.to_user.name.lower()}@upi"

    upi_link = generate_upi_link(
        to_upi_id=upi_id,
        to_name=body.to_user.name,
        amount=body.amount,
    )

    settlement_id = str(uuid.uuid4())
    now_iso = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")

    settlement_data = {
        "group_id": body.group_id,
        "from_user": body.from_user.model_dump(),
        "to_user": {**body.to_user.model_dump(), "upi_id": upi_id},
        "amount": body.amount,
        "upi_link": upi_link,
        "status": "pending",
        "created_at": now_iso,
        "settled_at": None,
    }
    db.collection("settlements").document(settlement_id).set(settlement_data)

    return SettlementResponse(id=settlement_id, **settlement_data)


@router.patch("/{settlement_id}/confirm", response_model=SettlementResponse)
async def confirm_settlement(
    settlement_id: str,
    current_user: dict = Depends(get_current_user),
):
    """
    Marks a settlement as 'completed' and sets the settled_at timestamp.
    Only the payer (from_user) or payee (to_user) can confirm.
    """
    db = get_db()
    doc = db.collection("settlements").document(settlement_id).get()

    if not doc.exists:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Settlement not found."
        )

    settlement = doc.to_dict()

    uid = current_user["id"]
    if (
        settlement["from_user"]["userId"] != uid
        and settlement["to_user"]["userId"] != uid
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only a party in this settlement can confirm it.",
        )

    if settlement.get("status") == "completed":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Settlement is already completed.",
        )

    now = datetime.now(timezone.utc)
    db.collection("settlements").document(settlement_id).update(
        {"status": "completed", "settled_at": now}
    )

    settlement.update({"status": "completed", "settled_at": now, "id": settlement_id})
    return SettlementResponse(**settlement)


@router.get("/{group_id}", response_model=list[SettlementResponse])
async def list_settlements(
    group_id: str,
    current_user: dict = Depends(get_current_user),
):
    """Returns all settlements for a group, sorted newest first."""
    db = get_db()

    if not db.collection("groups").document(group_id).get().exists:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Group not found.")

    docs = db.collection("settlements").where("group_id", "==", group_id).stream()
    settlements = [_doc_to_settlement(d) for d in docs]
    settlements.sort(
        key=lambda s: s.get("created_at") or datetime.min.replace(tzinfo=timezone.utc),
        reverse=True,
    )

    return [SettlementResponse(**s) for s in settlements]
