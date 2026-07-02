from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from core.dependencies import get_current_user
from firebase.firebase_init import get_db
from models.notification import NotificationResponse

router = APIRouter(prefix="/notifications", tags=["Notifications"])

@router.get("/", response_model=list[NotificationResponse])
async def list_notifications(
    current_user: dict = Depends(get_current_user),
):
    """Fetches all notifications for the authenticated user, sorted by timestamp descending."""
    db = get_db()
    uid = current_user["id"]
    
    docs = db.collection("notifications").where("user_id", "==", uid).stream()
    
    results = []
    for doc in docs:
        d = doc.to_dict()
        results.append(
            NotificationResponse(
                id=doc.id,
                user_id=d.get("user_id"),
                type=d.get("type", "notification"),
                message=d.get("message", ""),
                emoji=d.get("emoji"),
                read=d.get("read", False),
                timestamp=d.get("timestamp", datetime.now(timezone.utc).isoformat()),
            )
        )
    
    results.sort(key=lambda x: x.timestamp, reverse=True)
    return results

@router.post("/{notification_id}/read", status_code=status.HTTP_200_OK)
async def mark_notification_read(
    notification_id: str,
    current_user: dict = Depends(get_current_user),
):
    """Marks a single notification as read."""
    db = get_db()
    uid = current_user["id"]
    
    doc_ref = db.collection("notifications").document(notification_id)
    doc = doc_ref.get()
    
    if not doc.exists:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found.")
        
    data = doc.to_dict()
    if data.get("user_id") != uid:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to access this notification.")
        
    doc_ref.update({"read": True})
    return {"status": "success", "message": "Notification marked as read."}

@router.post("/read-all", status_code=status.HTTP_200_OK)
async def mark_all_notifications_read(
    current_user: dict = Depends(get_current_user),
):
    """Marks all pending notifications for this user as read."""
    db = get_db()
    uid = current_user["id"]
    
    docs = db.collection("notifications").where("user_id", "==", uid).where("read", "==", False).stream()
    
    batch = db.batch()
    count = 0
    for doc in docs:
        batch.update(doc.reference, {"read": True})
        count += 1
        
    if count > 0:
        batch.commit()
        
    return {"status": "success", "message": f"{count} notifications marked as read."}
