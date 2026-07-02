"""
routers/recurring.py
Recurring expense management endpoints.
"""
import uuid
from datetime import datetime, timezone, timedelta
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import JSONResponse

from core.dependencies import get_current_user
from firebase.firebase_init import get_db
from models.expense import CreateExpenseRequest, ExpenseResponse
from models.recurring import (
    CreateRecurringRequest,
    RecurringResponse,
    UpdateRecurringRequest,
)

router = APIRouter(prefix="/recurring", tags=["Recurring"])


def _calculate_next_due(frequency: str, base_date: datetime, custom_days: Optional[int] = None) -> datetime:
    if frequency == "daily":
        return base_date + timedelta(days=1)
    elif frequency == "weekly":
        return base_date + timedelta(days=7)
    elif frequency == "monthly":
        try:
            from dateutil.relativedelta import relativedelta
            return base_date + relativedelta(months=1)
        except Exception:
            return base_date + timedelta(days=30)
    elif frequency == "custom" and custom_days:
        return base_date + timedelta(days=custom_days)
    return base_date + timedelta(days=30)


def _doc_to_recurring(doc) -> dict:
    d = doc.to_dict()
    d["id"] = doc.id
    for field in ["next_due", "start_date", "end_date", "last_triggered", "created_at"]:
        val = d.get(field)
        if val and hasattr(val, "isoformat"):
            pass
            
    last_trig = d.get("last_triggered")
    triggered_today = False
    if last_trig:
        if hasattr(last_trig, "date"):
            try:
                triggered_today = last_trig.date() == datetime.now(timezone.utc).date()
            except Exception:
                pass
        elif isinstance(last_trig, str):
            try:
                dt = datetime.fromisoformat(last_trig.replace("Z", "+00:00"))
                triggered_today = dt.date() == datetime.now(timezone.utc).date()
            except Exception:
                pass

    d["triggered_today"] = triggered_today
    return d


@router.post("/", response_model=RecurringResponse, status_code=status.HTTP_201_CREATED)
async def create_recurring(
    body: CreateRecurringRequest,
    current_user: dict = Depends(get_current_user),
):
    """Creates a new recurring expense template."""
    db = get_db()

    if not db.collection("groups").document(body.group_id).get().exists:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Group not found.")

    recurring_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc)
    start = body.start_date or now

    data = {
        "group_id": body.group_id,
        "description": body.description,
        "amount": body.amount,
        "category": body.category,
        "paid_by": body.paid_by.model_dump(),
        "split_type": body.split_type,
        "splits": [s.model_dump() for s in body.splits],
        "frequency": body.frequency,
        "status": body.status,
        "start_date": start,
        "end_date": body.end_date,
        "custom_days": body.custom_days,
        "next_due": start,
        "last_triggered": None,
        "created_at": now,
        "created_by": current_user["id"],
    }
    db.collection("recurring_expenses").document(recurring_id).set(data)

    return RecurringResponse(id=recurring_id, **data)


@router.get("/{group_id}", response_model=list[RecurringResponse])
async def list_recurring(
    group_id: str,
    current_user: dict = Depends(get_current_user),
):
    """Returns all active/paused recurring expenses for a group."""
    db = get_db()

    if not db.collection("groups").document(group_id).get().exists:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Group not found.")

    docs = db.collection("recurring_expenses").where("group_id", "==", group_id).stream()
    items = [_doc_to_recurring(d) for d in docs]
    
    items = [item for item in items if item.get("status") != "deleted"]
    items.sort(key=lambda x: x.get("created_at") or datetime.min, reverse=False)

    return [RecurringResponse(**item) for item in items]


@router.patch("/{recurring_id}", response_model=RecurringResponse)
async def update_recurring(
    recurring_id: str,
    body: UpdateRecurringRequest,
    current_user: dict = Depends(get_current_user),
):
    """Updates fields of a recurring expense template."""
    db = get_db()
    doc_ref = db.collection("recurring_expenses").document(recurring_id)
    doc = doc_ref.get()

    if not doc.exists:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Recurring expense not found."
        )

    r = doc.to_dict()
    if r.get("created_by") != current_user["id"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the creator can update this recurring expense.",
        )

    update_data = {}
    body_dict = body.model_dump(exclude_unset=True)

    for field in [
        "description",
        "amount",
        "category",
        "frequency",
        "status",
        "next_due",
        "end_date",
        "custom_days",
    ]:
        if field in body_dict:
            update_data[field] = body_dict[field]

    if "paid_by" in body_dict and body_dict["paid_by"]:
        update_data["paid_by"] = body_dict["paid_by"]
    if "splits" in body_dict and body_dict["splits"]:
        update_data["splits"] = body_dict["splits"]

    if update_data:
        doc_ref.update(update_data)
        r.update(update_data)

    return RecurringResponse(id=recurring_id, **r)


@router.post("/{recurring_id}/trigger")
async def trigger_recurring(
    recurring_id: str,
    current_user: dict = Depends(get_current_user),
):
    """
    Manually triggers a recurring expense:
    1. Creates a real expense from the template.
    2. Advances next_due by the frequency interval.
    3. Updates last_triggered to now.
    """
    db = get_db()
    doc_ref = db.collection("recurring_expenses").document(recurring_id)
    doc = doc_ref.get()

    if not doc.exists:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Recurring expense not found."
        )

    r = {**doc.to_dict(), "id": recurring_id}

    now = datetime.now(timezone.utc)
    today_str = now.date().isoformat()

    existing = db.collection("expenses").where(
        "from_recurring", "==", recurring_id
    ).where(
        "date", "==", today_str
    ).get()

    if len(existing) > 0:
        next_due_val = r.get("next_due")
        next_due_str = str(next_due_val)
        if hasattr(next_due_val, "isoformat"):
            next_due_str = next_due_val.date().isoformat()
        return JSONResponse(
            status_code=409,
            content={
                "detail": f"This recurring expense was already triggered today. Next due date is {next_due_str}."
            }
        )

    expense_id = str(uuid.uuid4())
    
    expense_data = {
        "group_id": r["group_id"],
        "description": f"{r['description']} (Auto)",
        "amount": r["amount"],
        "category": r["category"],
        "paid_by": r["paid_by"],
        "split_type": r["split_type"],
        "splits": r["splits"],
        "date": today_str,
        "created_at": now,
        "created_by": current_user["id"],
        "from_recurring": recurring_id,
        "is_recurring": True,
    }
    db.collection("expenses").document(expense_id).set(expense_data)

    current_next_due = r.get("next_due")
    if isinstance(current_next_due, str):
        current_next_due = datetime.fromisoformat(current_next_due.replace("Z", "+00:00"))
    elif not current_next_due:
        current_next_due = now

    new_next_due = _calculate_next_due(r.get("frequency", "monthly"), current_next_due, r.get("custom_days"))
    
    update_fields = {
        "next_due": new_next_due,
        "last_triggered": now,
        "triggered_today": True
    }
    
    end_date = r.get("end_date")
    if end_date:
        if isinstance(end_date, str):
            end_date = datetime.fromisoformat(end_date.replace("Z", "+00:00"))
        if new_next_due > end_date:
            update_fields["status"] = "paused"

    doc_ref.update(update_fields)
    r.update(update_fields)

    return {
        "expense": ExpenseResponse(id=expense_id, **expense_data).model_dump(),
        "recurring": RecurringResponse(id=recurring_id, **r).model_dump()
    }


@router.get("/{group_id}/upcoming", response_model=list[RecurringResponse])
async def list_upcoming_recurring(
    group_id: str,
    current_user: dict = Depends(get_current_user),
):
    """Returns all active recurring expenses due in the next 30 days."""
    db = get_db()
    
    if not db.collection("groups").document(group_id).get().exists:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Group not found.")
        
    now = datetime.now(timezone.utc)
    limit_date = now + timedelta(days=30)
    
    docs = db.collection("recurring_expenses")\
             .where("group_id", "==", group_id)\
             .where("status", "==", "active")\
             .stream()
             
    items = [_doc_to_recurring(d) for d in docs]
    
    upcoming = []
    for item in items:
        next_due = item.get("next_due")
        if next_due:
            if isinstance(next_due, str):
                next_due = datetime.fromisoformat(next_due.replace("Z", "+00:00"))
            
            if next_due <= limit_date:
                upcoming.append(item)
                
    upcoming.sort(key=lambda x: x.get("next_due") or datetime.max)
    
    return [RecurringResponse(**item) for item in upcoming]


@router.delete("/{recurring_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_recurring(
    recurring_id: str,
    current_user: dict = Depends(get_current_user),
):
    """Marks a recurring expense as deleted. Only the creator can delete."""
    db = get_db()
    doc_ref = db.collection("recurring_expenses").document(recurring_id)
    doc = doc_ref.get()

    if not doc.exists:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Recurring expense not found."
        )

    r = doc.to_dict()
    if r.get("created_by") != current_user["id"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the creator can delete this recurring expense.",
        )

    doc_ref.update({"status": "deleted"})
