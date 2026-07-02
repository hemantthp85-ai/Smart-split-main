"""
main.py
SplitSmart FastAPI application entry point.
- Registers all routers
- Configures CORS
- Seeds Firestore with demo data on startup (if empty)
"""
import uuid
import logging
from contextlib import asynccontextmanager
from datetime import datetime, timezone, date

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from routers import auth, groups, expenses, settlements, recurring, ai, notifications

logger = logging.getLogger("splitsmart")
logging.basicConfig(level=logging.INFO)


def _seed_demo_data() -> None:
    """
    Seeds Firestore with demo users, a group, and expenses if the
    users collection is empty. Safe to call on every startup.
    """
    from firebase.firebase_init import get_db
    from utils.upi_helper import get_upi_id

    db = get_db()

    existing_users = list(db.collection("users").limit(1).stream())
    if existing_users:
        logger.info("Firestore already has data — skipping seed.")
        return

    logger.info("Seeding Firestore with demo data…")

    now = datetime.now(timezone.utc)

    demo_users = [
        {"name": "Rahul",   "phone": "9876543210", "upi_id": "rahul@okicici"},
        {"name": "Arun",    "phone": "9876543211", "upi_id": "arun@ybl"},
        {"name": "Karthik", "phone": "9876543212", "upi_id": "karthik@paytm"},
        {"name": "Priya",   "phone": "9876543213", "upi_id": "priya@okaxis"},
    ]

    user_ids: dict[str, str] = {}  # name → userId
    user_upis: dict[str, str] = {} # name → upiId
    for u in demo_users:
        uid = str(uuid.uuid4())
        user_ids[u["name"]] = uid
        user_upis[u["name"]] = u["upi_id"]
        db.collection("users").document(uid).set({
            "name": u["name"],
            "phone": u["phone"],
            "upi_id": u["upi_id"],
            "created_at": now,
        })

    group_id = str(uuid.uuid4())
    members = [
        {"userId": user_ids[n], "name": n, "upi_id": user_upis[n]}
        for n in ["Rahul", "Arun", "Karthik", "Priya"]
    ]

    db.collection("groups").document(group_id).set({
        "name": "Goa Trip 2025 🏖️",
        "invite_code": "GOA123",
        "members": members,
        "created_by": user_ids["Rahul"],
        "created_at": now,
    })

    def uid(name: str) -> str:
        return user_ids[name]

    def user_ref(name: str) -> dict:
        return {"userId": uid(name), "name": name, "upi_id": user_upis[name]}

    demo_expenses = [
        {
            "description": "Beach Villa (3 nights)",
            "amount": 12000.0,
            "category": "Rent",
            "paid_by": user_ref("Rahul"),
            "split_type": "equal",
            "splits": [
                {"userId": uid("Rahul"),   "name": "Rahul",   "amount": 3000.0},
                {"userId": uid("Arun"),    "name": "Arun",    "amount": 3000.0},
                {"userId": uid("Karthik"), "name": "Karthik", "amount": 3000.0},
                {"userId": uid("Priya"),   "name": "Priya",   "amount": 3000.0},
            ],
            "date": "2025-12-21",
        },
        {
            "description": "Scooter Rentals",
            "amount": 2400.0,
            "category": "Travel",
            "paid_by": user_ref("Arun"),
            "split_type": "equal",
            "splits": [
                {"userId": uid("Rahul"),   "name": "Rahul",   "amount": 600.0},
                {"userId": uid("Arun"),    "name": "Arun",    "amount": 600.0},
                {"userId": uid("Karthik"), "name": "Karthik", "amount": 600.0},
                {"userId": uid("Priya"),   "name": "Priya",   "amount": 600.0},
            ],
            "date": "2025-12-22",
        },
        {
            "description": "Seafood Dinner at Thalassa",
            "amount": 3600.0,
            "category": "Food",
            "paid_by": user_ref("Priya"),
            "split_type": "percentage",
            "splits": [
                {"userId": uid("Rahul"),   "name": "Rahul",   "amount": 1080.0},
                {"userId": uid("Arun"),    "name": "Arun",    "amount":  720.0},
                {"userId": uid("Karthik"), "name": "Karthik", "amount":  900.0},
                {"userId": uid("Priya"),   "name": "Priya",   "amount":  900.0},
            ],
            "date": "2025-12-22",
        },
        {
            "description": "Sunburn Festival Tickets",
            "amount": 5000.0,
            "category": "Entertainment",
            "paid_by": user_ref("Karthik"),
            "split_type": "exact",
            "splits": [
                {"userId": uid("Rahul"),   "name": "Rahul",   "amount": 1500.0},
                {"userId": uid("Arun"),    "name": "Arun",    "amount": 1000.0},
                {"userId": uid("Karthik"), "name": "Karthik", "amount": 1500.0},
                {"userId": uid("Priya"),   "name": "Priya",   "amount": 1000.0},
            ],
            "date": "2025-12-23",
        },
        {
            "description": "Fuel & Tolls",
            "amount": 1800.0,
            "category": "Travel",
            "paid_by": user_ref("Rahul"),
            "split_type": "equal",
            "splits": [
                {"userId": uid("Rahul"),   "name": "Rahul",   "amount": 450.0},
                {"userId": uid("Arun"),    "name": "Arun",    "amount": 450.0},
                {"userId": uid("Karthik"), "name": "Karthik", "amount": 450.0},
                {"userId": uid("Priya"),   "name": "Priya",   "amount": 450.0},
            ],
            "date": "2025-12-24",
        },
    ]

    for exp in demo_expenses:
        exp_id = str(uuid.uuid4())
        db.collection("expenses").document(exp_id).set({
            **exp,
            "group_id": group_id,
            "created_at": now,
            "created_by": exp["paid_by"]["userId"],
        })

    logger.info(
        "Seed complete: 4 users, 1 group (GOA123), 5 expenses."
    )


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Run seed on startup."""
    yield


app = FastAPI(
    title="SplitSmart API",
    description=(
        "Backend for SplitSmart — a group expense splitting app for Indian college students. "
        "Handles auth, groups, expenses, settlements, and recurring bills backed by Firestore."
    ),
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
)


app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


app.include_router(auth.router)
app.include_router(groups.router)
app.include_router(expenses.router)
app.include_router(settlements.router)
app.include_router(recurring.router)
app.include_router(ai.router)
app.include_router(notifications.router)


@app.get("/", tags=["Health"])
async def health():
    return {
        "status": "ok",
        "service": "SplitSmart API",
        "version": "1.0.0",
        "docs": "/docs",
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
