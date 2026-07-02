"""
test_backend.py — smoke tests that run without a live Firebase connection.
Run: python test_backend.py
"""
import sys
sys.path.insert(0, ".")

errors = []

try:
    from core.config import settings
    from core.security import create_access_token, verify_token
    from utils.debt_simplification import simplify_debts, get_user_net_balance
    from utils.upi_helper import generate_upi_link, get_upi_id
    from models.user import UserRegisterRequest, UserLoginRequest, UserResponse, AuthResponse, UserRef
    from models.group import CreateGroupRequest, JoinGroupRequest, GroupResponse, GroupListItem, BalanceEntry, ActivityItem
    from models.expense import CreateExpenseRequest, ExpenseResponse, SplitEntry
    from models.settlement import CreateSettlementRequest, SettlementResponse
    from models.recurring import CreateRecurringRequest, RecurringResponse
    print("[ OK ] All internal imports")
except Exception as e:
    errors.append(f"[FAIL] Internal imports: {e}")

try:
    token = create_access_token({"sub": "test-user-id-123"})
    payload = verify_token(token)
    assert payload["sub"] == "test-user-id-123"
    print("[ OK ] JWT create + verify round-trip")
except Exception as e:
    errors.append(f"[FAIL] JWT: {e}")

try:
    expenses = [
        {"paid_by": {"userId": "u1", "name": "Rahul"},   "amount": 12000, "splits": [
            {"userId": "u1", "name": "Rahul",   "amount": 3000},
            {"userId": "u2", "name": "Arun",    "amount": 3000},
            {"userId": "u3", "name": "Karthik", "amount": 3000},
            {"userId": "u4", "name": "Priya",   "amount": 3000},
        ]},
        {"paid_by": {"userId": "u2", "name": "Arun"},    "amount": 2400, "splits": [
            {"userId": "u1", "name": "Rahul",   "amount": 600},
            {"userId": "u2", "name": "Arun",    "amount": 600},
            {"userId": "u3", "name": "Karthik", "amount": 600},
            {"userId": "u4", "name": "Priya",   "amount": 600},
        ]},
        {"paid_by": {"userId": "u4", "name": "Priya"},   "amount": 3600, "splits": [
            {"userId": "u1", "name": "Rahul",   "amount": 1080},
            {"userId": "u2", "name": "Arun",    "amount":  720},
            {"userId": "u3", "name": "Karthik", "amount":  900},
            {"userId": "u4", "name": "Priya",   "amount":  900},
        ]},
        {"paid_by": {"userId": "u3", "name": "Karthik"}, "amount": 5000, "splits": [
            {"userId": "u1", "name": "Rahul",   "amount": 1500},
            {"userId": "u2", "name": "Arun",    "amount": 1000},
            {"userId": "u3", "name": "Karthik", "amount": 1500},
            {"userId": "u4", "name": "Priya",   "amount": 1000},
        ]},
        {"paid_by": {"userId": "u1", "name": "Rahul"},   "amount": 1800, "splits": [
            {"userId": "u1", "name": "Rahul",   "amount": 450},
            {"userId": "u2", "name": "Arun",    "amount": 450},
            {"userId": "u3", "name": "Karthik", "amount": 450},
            {"userId": "u4", "name": "Priya",   "amount": 450},
        ]},
    ]
    result = simplify_debts(expenses, [])
    assert len(result) > 0, "Should have debts"

    net_check = {}
    for t in result:
        f, to = t["from_user"]["userId"], t["to_user"]["userId"]
        net_check[f] = net_check.get(f, 0) - t["amount"]
        net_check[to] = net_check.get(to, 0) + t["amount"]

    print(f"[ OK ] Debt simplification: {len(result)} transaction(s) from 5 expenses")
    for t in result:
        print(f"       {t['from_user']['name']} -> {t['to_user']['name']}: Rs.{t['amount']}")
except Exception as e:
    errors.append(f"[FAIL] Debt simplification: {e}")

try:
    link = generate_upi_link("Rahul", 750.0)
    assert link.startswith("upi://pay"), "Wrong scheme"
    assert "pa=rahul%40upi" in link or "pa=rahul@upi" in link, "Missing UPI ID"
    assert "am=750" in link, "Wrong amount"
    print(f"[ OK ] UPI link: {link[:60]}...")
except Exception as e:
    errors.append(f"[FAIL] UPI link: {e}")

try:
    from pydantic import ValidationError
    good = CreateExpenseRequest(
        group_id="g1", description="Test", amount=1000, category="Food",
        paid_by=UserRef(userId="u1", name="Rahul"),
        splits=[
            SplitEntry(userId="u1", name="Rahul", amount=500),
            SplitEntry(userId="u2", name="Arun",  amount=500),
        ],
    )
    assert good.amount == 1000
    print("[ OK ] Pydantic: valid split accepted")

    try:
        CreateExpenseRequest(
            group_id="g1", description="Test", amount=1000, category="Food",
            paid_by=UserRef(userId="u1", name="Rahul"),
            splits=[SplitEntry(userId="u1", name="Rahul", amount=400)],
        )
        errors.append("[FAIL] Pydantic: bad split should have raised")
    except (ValidationError, ValueError):
        print("[ OK ] Pydantic: bad split correctly rejected (sum 400 != 1000)")
except Exception as e:
    errors.append(f"[FAIL] Pydantic validation: {e}")

try:
    assert settings.ALGORITHM == "HS256"
    assert settings.ACCESS_TOKEN_EXPIRE_MINUTES > 0
    print(f"[ OK ] Settings: algorithm={settings.ALGORITHM}, token_ttl={settings.ACCESS_TOKEN_EXPIRE_MINUTES}min")
except Exception as e:
    errors.append(f"[FAIL] Settings: {e}")

print()
if errors:
    print("FAILURES:")
    for e in errors:
        print(f"  {e}")
    sys.exit(1)
else:
    print("All smoke tests passed!")
