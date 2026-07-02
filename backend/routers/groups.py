"""
routers/groups.py
Group management endpoints.
"""
import uuid
import string
import random
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status

from core.dependencies import get_current_user
from firebase.firebase_init import get_db
from models.group import (
    ActivityItem,
    BalanceEntry,
    CreateGroupRequest,
    GroupListItem,
    GroupResponse,
    JoinGroupRequest,
)
from models.user import UserRef
from utils.debt_simplification import get_user_net_balance, simplify_debts
from utils.upi_helper import generate_upi_link, get_upi_id

router = APIRouter(prefix="/groups", tags=["Groups"])


def _generate_invite_code(length: int = 6) -> str:
    chars = string.ascii_uppercase + string.digits
    chars = chars.replace("O", "").replace("0", "").replace("I", "").replace("1", "")
    return "".join(random.choices(chars, k=length))


def _doc_to_group(doc) -> dict:
    d = doc.to_dict()
    d["id"] = doc.id
    return d


def _fetch_group_or_404(db, group_id: str) -> dict:
    doc = db.collection("groups").document(group_id).get()
    if not doc.exists:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Group not found.")
    return _doc_to_group(doc)


def _fetch_group_expenses(db, group_id: str) -> list[dict]:
    return [
        {**d.to_dict(), "id": d.id}
        for d in db.collection("expenses").where("group_id", "==", group_id).stream()
    ]


def _fetch_group_settlements(db, group_id: str) -> list[dict]:
    return [
        {**d.to_dict(), "id": d.id}
        for d in db.collection("settlements").where("group_id", "==", group_id).stream()
    ]


@router.post("/create", response_model=GroupResponse, status_code=status.HTTP_201_CREATED)
async def create_group(
    body: CreateGroupRequest,
    current_user: dict = Depends(get_current_user),
):
    db = get_db()

    creator_ref = UserRef(
        userId=current_user["id"],
        name=current_user["name"],
        upi_id=current_user.get("upi_id", get_upi_id(current_user["name"])),
    )

    creator_name_lower = current_user["name"].lower().strip()
    filtered_members = []
    for m in body.members:
        if m.name.lower().strip() == creator_name_lower or m.userId == current_user["id"]:
            continue

        if m.phone:
            clean_phone = "".join(c for c in m.phone if c.isdigit())
            if len(clean_phone) >= 10:
                target_phone = clean_phone[-10:]
                user_query = db.collection("users").where("phone", ">=", target_phone).stream()
                found_user = None
                for u in user_query:
                    u_data = u.to_dict()
                    u_phone_clean = "".join(c for c in u_data.get("phone", "") if c.isdigit())
                    if u_phone_clean.endswith(target_phone):
                        found_user = {**u_data, "id": u.id}
                        break
                
                if found_user:
                    m.userId = found_user["id"]
                    m.upi_id = found_user.get("upi_id")
                    m.name = found_user["name"]

        filtered_members.append(m)

    members = [creator_ref] + filtered_members

    for _ in range(10):
        code = _generate_invite_code()
        clash = list(
            db.collection("groups").where("invite_code", "==", code).limit(1).stream()
        )
        if not clash:
            break
    else:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Could not generate a unique invite code. Please try again.",
        )

    group_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc)
    group_data = {
        "name": body.name.strip(),
        "invite_code": code,
        "members": [m.model_dump() for m in members],
        "created_by": current_user["id"],
        "created_at": now,
        "budget": body.budget,
    }
    db.collection("groups").document(group_id).set(group_data)

    return GroupResponse(id=group_id, **group_data)


@router.post("/join", response_model=GroupResponse)
async def join_group(
    body: JoinGroupRequest,
    current_user: dict = Depends(get_current_user),
):
    db = get_db()
    invite_code = body.invite_code.strip().upper()

    docs = list(
        db.collection("groups").where("invite_code", "==", invite_code).limit(1).stream()
    )
    if not docs:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No group found with invite code '{invite_code}'.",
        )

    doc = docs[0]
    group = _doc_to_group(doc)
    members: list[dict] = group.get("members", [])

    joiner_name_lower = current_user["name"].lower().strip()
    existing_by_id = None
    existing_by_name_idx = -1

    for idx, m in enumerate(members):
        if m.get("userId") == current_user["id"]:
            existing_by_id = m
            break
        if m.get("name", "").lower().strip() == joiner_name_lower:
            existing_by_name_idx = idx

    if not existing_by_id:
        joiner_ref = {
            "userId": current_user["id"],
            "name": current_user["name"],
            "upi_id": current_user.get("upi_id", get_upi_id(current_user["name"])),
        }
        if existing_by_name_idx != -1:
            members[existing_by_name_idx] = joiner_ref
        else:
            members.append(joiner_ref)

        db.collection("groups").document(doc.id).update({"members": members})
        group["members"] = members

    return GroupResponse(**group)


@router.get("/", response_model=list[GroupListItem])
async def list_groups(current_user: dict = Depends(get_current_user)):
    """Returns all groups the current user is a member of, with net balance."""
    db = get_db()
    uid = current_user["id"]

    all_groups = [
        _doc_to_group(d) for d in db.collection("groups").stream()
    ]

    user_groups = [
        g for g in all_groups
        if any(m.get("userId") == uid for m in g.get("members", []))
    ]

    result = []
    for g in user_groups:
        expenses = _fetch_group_expenses(db, g["id"])
        settlements = _fetch_group_settlements(db, g["id"])
        net = get_user_net_balance(uid, expenses, settlements)
        result.append(
            GroupListItem(
                id=g["id"],
                name=g["name"],
                invite_code=g["invite_code"],
                members=g.get("members", []),
                member_count=len(g.get("members", [])),
                created_at=g.get("created_at"),
                user_net_balance=net,
            )
        )

    return result


@router.get("/{group_id}", response_model=GroupResponse)
async def get_group(
    group_id: str,
    current_user: dict = Depends(get_current_user),
):
    db = get_db()
    group = _fetch_group_or_404(db, group_id)
    return GroupResponse(**group)


def get_days_pending(created_at_val) -> int:
    if not created_at_val:
        return 0
    try:
        if isinstance(created_at_val, str):
            created_str = created_at_val.replace("Z", "+00:00")
            created = datetime.fromisoformat(created_str)
        else:
            created = created_at_val
        
        now = datetime.now(timezone.utc)
        if created.tzinfo is None:
            created = created.replace(tzinfo=timezone.utc)
        return max(0, (now - created).days)
    except Exception:
        return 0


@router.get("/{group_id}/balances", response_model=list[BalanceEntry])
async def get_group_balances(
    group_id: str,
    current_user: dict = Depends(get_current_user),
):
    """Runs debt simplification and returns minimised transactions with UPI links."""
    db = get_db()
    group = _fetch_group_or_404(db, group_id)

    members = group.get("members", [])
    upi_map = {}
    for m in members:
        if isinstance(m, dict) and m.get("userId"):
            upi_map[m["userId"]] = m.get("upi_id")

    expenses = _fetch_group_expenses(db, group_id)
    raw_settlements = _fetch_group_settlements(db, group_id)
    settlements = [s for s in raw_settlements if s.get("status") == "completed"]

    simplified = simplify_debts(expenses, settlements)

    pending_map = {}
    for s in raw_settlements:
        if s.get("status") == "pending":
            f_id = s.get("from_user", {}).get("userId")
            t_id = s.get("to_user", {}).get("userId")
            if f_id and t_id:
                pending_map[(f_id, t_id)] = s

    result = []
    for txn in simplified:
        to_user = txn["to_user"]
        to_uid = to_user["userId"]
        real_upi = upi_map.get(to_uid) or to_user.get("upi_id")

        upi_link = generate_upi_link(
            to_upi_id=real_upi,
            to_name=to_user["name"],
            amount=txn["amount"],
        )

        from_uid = txn["from_user"]["userId"]
        from_user_ref = UserRef(
            userId=from_uid,
            name=txn["from_user"]["name"],
            upi_id=upi_map.get(from_uid) or txn["from_user"].get("upi_id"),
        )

        to_user_ref = UserRef(
            userId=to_uid,
            name=to_user["name"],
            upi_id=real_upi,
        )

        pending_s = pending_map.get((from_uid, to_uid))
        status_val = "pending"
        created_at_val = None
        days_pending_val = 0

        if pending_s:
            status_val = pending_s.get("status", "pending")
            created_at_val = pending_s.get("created_at")
            if created_at_val:
                if isinstance(created_at_val, datetime):
                    created_at_iso = created_at_val.isoformat().replace("+00:00", "Z")
                else:
                    created_at_iso = str(created_at_val)
                created_at_val = created_at_iso
                days_pending_val = get_days_pending(created_at_iso)

        result.append(
            BalanceEntry(
                from_user=from_user_ref,
                to_user=to_user_ref,
                amount=txn["amount"],
                upi_link=upi_link,
                status=status_val,
                created_at=created_at_val,
                days_pending=days_pending_val,
            )
        )

    return result


@router.get("/{group_id}/activity", response_model=list[ActivityItem])
async def get_group_activity(
    group_id: str,
    current_user: dict = Depends(get_current_user),
):
    """Returns a combined chronological feed of expenses and settlements."""
    db = get_db()
    _fetch_group_or_404(db, group_id)

    feed: list[ActivityItem] = []

    for e in _fetch_group_expenses(db, group_id):
        feed.append(
            ActivityItem(
                id=e["id"],
                type="expense",
                description=f"{e['paid_by']['name']} added \"{e['description']}\" ₹{e['amount']:.0f}",
                actor_name=e["paid_by"]["name"],
                amount=e["amount"],
                timestamp=e.get("created_at"),
            )
        )

    for s in _fetch_group_settlements(db, group_id):
        feed.append(
            ActivityItem(
                id=s["id"],
                type="settlement",
                description=(
                    f"{s['from_user']['name']} settled ₹{s['amount']:.0f} "
                    f"with {s['to_user']['name']}"
                    + (" ✅" if s.get("status") == "completed" else " ⏳")
                ),
                actor_name=s["from_user"]["name"],
                amount=s["amount"],
                timestamp=s.get("created_at"),
            )
        )

    reaction_docs = db.collection("activity").where("group_id", "==", group_id).stream()
    for doc in reaction_docs:
        act = doc.to_dict()
        ts_val = act.get("timestamp")
        ts_dt = None
        if ts_val:
            try:
                ts_dt = datetime.fromisoformat(ts_val.replace("Z", "+00:00"))
            except Exception:
                pass
        feed.append(
            ActivityItem(
                id=doc.id,
                type=act.get("type", "reaction"),
                description=f"{act.get('emoji', '')} {act.get('user', '')} reacted to '{act.get('expense_description', '')}'",
                actor_name=act.get("user", ""),
                amount=0.0,
                timestamp=ts_dt,
            )
        )

    feed.sort(key=lambda x: x.timestamp or datetime.min.replace(tzinfo=timezone.utc), reverse=True)
    return feed


@router.delete("/{group_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_group(
    group_id: str,
    current_user: dict = Depends(get_current_user),
):
    """
    Deletes a group. Only the creator of the group can delete it.
    Associated expenses, settlements, and recurring expenses are deleted.
    """
    db = get_db()
    group_ref = db.collection("groups").document(group_id)
    group_doc = group_ref.get()

    if not group_doc.exists:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Group not found."
        )

    group_data = group_doc.to_dict()
    member_ids = [m.get("userId") for m in group_data.get("members", []) if isinstance(m, dict)]
    if current_user["id"] not in member_ids and group_data.get("created_by") != current_user["id"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only group members can delete this group."
        )

    expenses = db.collection("expenses").where("group_id", "==", group_id).stream()
    for e in expenses:
        db.collection("expenses").document(e.id).delete()

    settlements = db.collection("settlements").where("group_id", "==", group_id).stream()
    for s in settlements:
        db.collection("settlements").document(s.id).delete()

    recurring = db.collection("recurring_expenses").where("group_id", "==", group_id).stream()
    for r in recurring:
        db.collection("recurring_expenses").document(r.id).delete()

    group_ref.delete()


@router.get("/{group_id}/summary")
async def get_group_summary(
    group_id: str,
    current_user: dict = Depends(get_current_user),
):
    """Calculates group spending, member balances, category summary, and simplified settlement steps."""
    db = get_db()
    group = _fetch_group_or_404(db, group_id)
    members = group.get("members", [])

    upi_map = {}
    for m in members:
        if isinstance(m, dict) and m.get("userId"):
            upi_map[m["userId"]] = m.get("upi_id") or get_upi_id(m["name"])

    expenses = _fetch_group_expenses(db, group_id)
    settlements = _fetch_group_settlements(db, group_id)
    completed_settlements = [s for s in settlements if s.get("status") == "completed"]

    total_owed = {m["userId"]: 0.0 for m in members}
    for expense in expenses:
        for split in expense.get("splits", []):
            uid = split["userId"]
            if uid in total_owed:
                total_owed[uid] += float(split["amount"])

    total_paid = {m["userId"]: 0.0 for m in members}
    expenses_paid_map = {m["userId"]: [] for m in members}
    for expense in expenses:
        payer_id = expense["paid_by"]["userId"]
        if payer_id in total_paid:
            total_paid[payer_id] += float(expense["amount"])
            expenses_paid_map[payer_id].append({
                "id": expense["id"],
                "description": expense["description"],
                "amount": float(expense["amount"]),
                "category": expense.get("category", "Other"),
                "date": expense.get("date")
            })

    for s in completed_settlements:
        from_uid = s["from_user"]["userId"]
        to_uid = s["to_user"]["userId"]
        amount = float(s["amount"])
        if from_uid in total_paid:
            total_paid[from_uid] += amount
        if to_uid in total_paid:
            total_paid[to_uid] -= amount

    member_balances = []
    for m in members:
        uid = m["userId"]
        paid = total_paid.get(uid, 0.0)
        owed = total_owed.get(uid, 0.0)
        balance = paid - owed

        paid = round(paid, 2)
        owed = round(owed, 2)
        balance = round(balance, 2)

        status_str = "settled"
        if balance > 0.5:
            status_str = "receives"
        elif balance < -0.5:
            status_str = "owes"

        member_balances.append({
            "userId": uid,
            "name": m["name"],
            "upi_id": upi_map.get(uid) or m.get("upi_id") or get_upi_id(m["name"]),
            "total_paid": paid,
            "total_owed": owed,
            "balance": balance,
            "status": status_str,
            "expenses_paid": expenses_paid_map.get(uid, [])
        })

    simplified = simplify_debts(expenses, settlements)
    settlement_steps = []
    for txn in simplified:
        to_user = txn["to_user"]
        to_uid = to_user["userId"]
        real_upi = upi_map.get(to_uid) or to_user.get("upi_id") or get_upi_id(to_user["name"])

        upi_link = generate_upi_link(
            to_name=to_user["name"],
            amount=txn["amount"],
            upi_id=real_upi,
            note="BALANCEIQ Settlement"
        )

        from_uid = txn["from_user"]["userId"]

        settlement_steps.append({
            "from_user": {
                "userId": from_uid,
                "name": txn["from_user"]["name"],
                "upi_id": upi_map.get(from_uid) or txn["from_user"].get("upi_id") or get_upi_id(txn["from_user"]["name"])
            },
            "to_user": {
                "userId": to_uid,
                "name": to_user["name"],
                "upi_id": real_upi
            },
            "amount": round(txn["amount"], 2),
            "upi_link": upi_link,
            "status": "pending"
        })

    grand_total = round(sum(float(e["amount"]) for e in expenses), 2)

    by_category = {}
    for e in expenses:
        cat = e.get("category", "Other")
        by_category[cat] = round(by_category.get(cat, 0.0) + float(e["amount"]), 2)

    start_date = None
    end_date = None
    if expenses:
        dates = []
        for e in expenses:
            d = e.get("date")
            if d:
                if isinstance(d, str):
                    dates.append(d)
                else:
                    dates.append(d.isoformat())
        if dates:
            start_date = min(dates)
            end_date = max(dates)

    return {
        "group_name": group["name"],
        "grand_total": grand_total,
        "expense_count": len(expenses),
        "member_count": len(members),
        "date_range": {
            "start": start_date,
            "end": end_date
        } if start_date else None,
        "by_category": by_category,
        "member_balances": member_balances,
        "settlement_steps": settlement_steps
    }
