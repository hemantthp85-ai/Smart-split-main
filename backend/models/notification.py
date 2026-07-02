from pydantic import BaseModel
from typing import Optional

class NotificationResponse(BaseModel):
    id: str
    user_id: str
    type: str
    message: str
    emoji: Optional[str] = None
    read: bool
    timestamp: str
