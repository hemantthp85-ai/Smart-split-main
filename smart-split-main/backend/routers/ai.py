"""
routers/ai.py
AI-like natural language expense parsing router.
Uses the local NLP parser to resolve details from the input sentence.
"""
from fastapi import APIRouter, Depends, HTTPException, status
from core.dependencies import get_current_user
from firebase.firebase_init import get_db
from pydantic import BaseModel
from utils.parser import parse_expense_text

router = APIRouter(prefix="/ai", tags=["AI"])

class ParseExpenseRequest(BaseModel):
    text: str
    group_id: str

@router.post("/parse-expense")
async def parse_expense(
    body: ParseExpenseRequest,
    current_user: dict = Depends(get_current_user),
):
    """Parses natural language text into a structured expense using local NLP rules."""
    db = get_db()
    
    group_doc = db.collection("groups").document(body.group_id).get()
    if not group_doc.exists:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, 
            detail="Group not found."
        )
        
    group_data = group_doc.to_dict()
    members = group_data.get("members", [])
    
    parsed = parse_expense_text(body.text, members)
    
    paid_by_user = None
    for m in members:
        if m["name"].lower() == parsed["paid_by_name"].lower():
            paid_by_user = m
            break
            
    if not paid_by_user:
        for m in members:
            if m["userId"] == current_user["id"]:
                paid_by_user = m
                break
        if not paid_by_user and members:
            paid_by_user = members[0]
            
    parsed["paid_by"] = paid_by_user
    
    split_members_resolved = []
    for member_name in parsed["members"]:
        for m in members:
            if m["name"].lower() == member_name.lower():
                split_members_resolved.append(m)
                break
                
    if not split_members_resolved:
        split_members_resolved = members
        
    parsed["split_members"] = split_members_resolved
    
    return parsed
