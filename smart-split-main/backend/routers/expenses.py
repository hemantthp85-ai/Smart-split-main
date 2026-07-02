"""
routers/expenses.py
Expense CRUD endpoints.
"""
import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status

from core.dependencies import get_current_user
from firebase.firebase_init import get_db
from models.expense import CreateExpenseRequest, ExpenseResponse

router = APIRouter(prefix="/expenses", tags=["Expenses"])


def _doc_to_expense(doc) -> dict:
    d = doc.to_dict()
    d["id"] = doc.id
    if hasattr(d.get("date"), "isoformat"):
        d["date"] = d["date"].date() if hasattr(d["date"], "date") else d["date"]
    return d


@router.post("/", response_model=ExpenseResponse, status_code=status.HTTP_201_CREATED)
async def create_expense(
    body: CreateExpenseRequest,
    current_user: dict = Depends(get_current_user),
):
    """
    Creates a new expense. Validates that splits sum ≈ total amount (±₹1).
    The model_validator on CreateExpenseRequest handles this automatically.
    """
    db = get_db()

    group_doc = db.collection("groups").document(body.group_id).get()
    if not group_doc.exists:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Group not found.")

    expense_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc)

    expense_data = {
        "group_id": body.group_id,
        "description": body.description,
        "amount": body.amount,
        "category": body.category,
        "paid_by": body.paid_by.model_dump(),
        "split_type": body.split_type,
        "splits": [s.model_dump() for s in body.splits],
        "date": body.date.isoformat(),
        "created_at": now,
        "created_by": current_user["id"],
    }
    db.collection("expenses").document(expense_id).set(expense_data)

    return ExpenseResponse(id=expense_id, **expense_data)


@router.get("/search")
async def search_expenses(
    group_id: Optional[str] = Query(None),
    q: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    paid_by: Optional[str] = Query(None),
    member: Optional[str] = Query(None),
    split_type: Optional[str] = Query(None),
    start_date: Optional[str] = Query(None),
    end_date: Optional[str] = Query(None),
    min_amount: Optional[float] = Query(None),
    max_amount: Optional[float] = Query(None),
    sort_by: Optional[str] = Query("date_desc"),
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1),
    current_user: dict = Depends(get_current_user),
):
    """
    Search and filter expenses across groups.
    """
    db = get_db()
    
    target_group_ids = []
    if group_id:
        g_doc = db.collection("groups").document(group_id).get()
        if not g_doc.exists:
            raise HTTPException(status_code=404, detail="Group not found.")
        g_data = g_doc.to_dict()
        members = g_data.get("members", [])
        if not any(m.get("userId") == current_user["id"] for m in members):
            raise HTTPException(status_code=403, detail="You are not a member of this group.")
        target_group_ids = [group_id]
    else:
        groups_docs = db.collection("groups").stream()
        for g_doc in groups_docs:
            g_data = g_doc.to_dict()
            members = g_data.get("members", [])
            if any(m.get("userId") == current_user["id"] for m in members):
                target_group_ids.append(g_doc.id)
                
    if not target_group_ids:
        return {
            "expenses": [],
            "total_count": 0,
            "total_amount": 0.0,
            "page": page,
            "per_page": per_page,
            "has_more": False
        }
        
    raw_expenses = []
    for gid in target_group_ids:
        exp_docs = db.collection("expenses").where("group_id", "==", gid).stream()
        for doc in exp_docs:
            raw_expenses.append(_doc_to_expense(doc))
            
    filtered = []
    for e in raw_expenses:
        if q:
            q_lower = q.lower().strip()
            desc = e.get("description", "").lower()
            cat = e.get("category", "").lower()
            payer_name = e.get("paid_by", {}).get("name", "").lower()
            split_names = [s.get("name", "").lower() for s in e.get("splits", [])]
            amt_str = str(e.get("amount", ""))
            
            matches_q = (
                q_lower in desc or 
                q_lower in cat or 
                q_lower in payer_name or 
                any(q_lower in s_name for s_name in split_names) or
                q_lower in amt_str
            )
            if not matches_q:
                continue
                
        if category:
            cats = [c.strip().lower() for c in category.split(",") if c.strip()]
            if e.get("category", "").lower() not in cats:
                continue
                
        if paid_by:
            if e.get("paid_by", {}).get("userId") != paid_by:
                continue
                
        if member:
            involved = (
                e.get("paid_by", {}).get("userId") == member or
                any(s.get("userId") == member for s in e.get("splits", []))
            )
            if not involved:
                continue
                
        if split_type:
            if e.get("split_type") != split_type:
                continue
                
        if start_date:
            if str(e.get("date", "")) < start_date:
                continue
        if end_date:
            if str(e.get("date", "")) > end_date:
                continue
                
        if min_amount is not None:
            if e.get("amount", 0.0) < min_amount:
                continue
        if max_amount is not None:
            if e.get("amount", 0.0) > max_amount:
                continue
                
        filtered.append(e)
        
    if sort_by == "date_desc":
        filtered.sort(key=lambda x: (str(x.get("date", "")), str(x.get("created_at", ""))), reverse=True)
    elif sort_by == "date_asc":
        filtered.sort(key=lambda x: (str(x.get("date", "")), str(x.get("created_at", ""))), reverse=False)
    elif sort_by == "amount_desc":
        filtered.sort(key=lambda x: (float(x.get("amount", 0.0)), str(x.get("date", ""))), reverse=True)
    elif sort_by == "amount_asc":
        filtered.sort(key=lambda x: (float(x.get("amount", 0.0)), str(x.get("date", ""))), reverse=False)
    else:
        filtered.sort(key=lambda x: (str(x.get("date", "")), str(x.get("created_at", ""))), reverse=True)
        
    total_count = len(filtered)
    total_amount = sum(float(x.get("amount", 0.0)) for x in filtered)
    
    start_idx = (page - 1) * per_page
    end_idx = start_idx + per_page
    paginated = filtered[start_idx:end_idx]
    has_more = end_idx < total_count
    
    return {
        "expenses": [ExpenseResponse(**x) for x in paginated],
        "total_count": total_count,
        "total_amount": total_amount,
        "page": page,
        "per_page": per_page,
        "has_more": has_more
    }


@router.get("/{group_id}", response_model=list[ExpenseResponse])
async def list_expenses(
    group_id: str,
    category: Optional[str] = Query(None),
    paid_by: Optional[str] = Query(None, description="Filter by userId"),
    start_date: Optional[str] = Query(None, description="YYYY-MM-DD"),
    end_date: Optional[str] = Query(None, description="YYYY-MM-DD"),
    current_user: dict = Depends(get_current_user),
):
    """
    Returns all expenses for a group, sorted newest first.
    Supports optional filters: category, paid_by (userId), start_date, end_date.
    """
    db = get_db()

    if not db.collection("groups").document(group_id).get().exists:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Group not found.")

    try:
        from datetime import timedelta
        now = datetime.now(timezone.utc)
        recurring_docs = db.collection("recurring_expenses").where("group_id", "==", group_id).stream()
        for r_doc in recurring_docs:
            r = r_doc.to_dict()
            r_id = r_doc.id
            next_due = r.get("next_due")
            if next_due:
                if isinstance(next_due, str):
                    next_due = datetime.fromisoformat(next_due.replace("Z", "+00:00"))
                if next_due <= now:
                    expense_id = str(uuid.uuid4())
                    expense_data = {
                        "group_id": group_id,
                        "description": r["description"],
                        "amount": r["amount"],
                        "category": r["category"],
                        "paid_by": r["paid_by"],
                        "split_type": r["split_type"],
                        "splits": r["splits"],
                        "date": now.date().isoformat(),
                        "created_at": now,
                        "created_by": r.get("created_by") or current_user["id"],
                        "from_recurring": r_id,
                    }
                    db.collection("expenses").document(expense_id).set(expense_data)

                    freq = r.get("frequency", "monthly").lower()
                    if freq == "weekly":
                        new_next_due = next_due + timedelta(days=7)
                    else:
                        new_next_due = next_due + timedelta(days=30)
                    
                    db.collection("recurring_expenses").document(r_id).update(
                        {"next_due": new_next_due}
                    )
    except Exception as e:
        import logging
        logging.getLogger("splitsmart").warning(f"Failed to auto-trigger recurring expenses: {e}")

    query = db.collection("expenses").where("group_id", "==", group_id)

    if category:
        query = query.where("category", "==", category)

    docs = list(query.stream())
    expenses = [_doc_to_expense(d) for d in docs]

    if paid_by:
        expenses = [e for e in expenses if e.get("paid_by", {}).get("userId") == paid_by]
    if start_date:
        expenses = [e for e in expenses if str(e.get("date", "")) >= start_date]
    if end_date:
        expenses = [e for e in expenses if str(e.get("date", "")) <= end_date]

    expenses.sort(
        key=lambda e: (str(e.get("date", "")), str(e.get("created_at", ""))),
        reverse=True,
    )

    return [ExpenseResponse(**e) for e in expenses]


@router.delete("/{expense_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_expense(
    expense_id: str,
    current_user: dict = Depends(get_current_user),
):
    """
    Deletes an expense. Only the creator of the expense can delete it.
    Raises 403 if the current user didn't create it.
    """
    db = get_db()
    doc = db.collection("expenses").document(expense_id).get()

    if not doc.exists:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Expense not found.")

    expense = doc.to_dict()
    if expense.get("created_by") != current_user["id"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only delete expenses you created.",
        )

    db.collection("expenses").document(expense_id).delete()


@router.post("/{expense_id}/react", status_code=status.HTTP_200_OK)
async def react_to_expense(
    expense_id: str,
    reaction: dict,
    current_user = Depends(get_current_user),
):
    """
    Toggles an emoji reaction on an expense.
    Also creates an entry in group activity feed and notifies the expense creator.
    """
    db = get_db()
    emoji = reaction.get("emoji")
    if emoji not in ["😂", "💀", "🔥", "❤️", "😮", "🤑"]:
        raise HTTPException(status_code=400, detail="Invalid emoji")

    expense_ref = db.collection("expenses").document(expense_id)
    expense = expense_ref.get()

    if not expense.exists:
        raise HTTPException(status_code=404, detail="Expense not found")

    expense_data = expense.to_dict()
    reactions = expense_data.get("reactions", {})

    if emoji not in reactions:
        reactions[emoji] = []

    user_id = current_user["id"]

    if user_id in reactions[emoji]:
        reactions[emoji].remove(user_id)
    else:
        reactions[emoji].append(user_id)

    reactions = {k: v for k, v in reactions.items() if v}
    expense_ref.update({"reactions": reactions})

    activity_id = str(uuid.uuid4())
    db.collection("activity").document(activity_id).set({
        "group_id": expense_data["group_id"],
        "type": "reaction",
        "user": current_user["name"],
        "user_id": current_user["id"],
        "emoji": emoji,
        "expense_id": expense_id,
        "expense_description": expense_data.get("description", ""),
        "timestamp": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
    })

    creator_id = expense_data.get("paid_by", {}).get("userId")
    if creator_id and user_id != creator_id:
        notification_id = str(uuid.uuid4())
        db.collection("notifications").document(notification_id).set({
            "user_id": creator_id,
            "type": "reaction",
            "emoji": emoji,
            "message": f"{current_user['name']} reacted {emoji} to your '{expense_data.get('description', '')}' expense",
            "read": False,
            "timestamp": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        })

    return {"reactions": reactions}
