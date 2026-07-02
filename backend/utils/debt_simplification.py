"""
utils/debt_simplification.py
Greedy net-balance debt minimization algorithm.
"""
from collections import defaultdict


def simplify_debts(expenses: list[dict], settlements: list[dict]) -> list[dict]:
    """
    Minimizes the number of transactions needed to settle all debts.

    Args:
        expenses: List of expense dicts, each with:
                  {
                    "paid_by": {"userId": str, "name": str},
                    "splits":  [{"userId": str, "name": str, "amount": float}],
                    "amount":  float
                  }
        settlements: List of COMPLETED settlement dicts, each with:
                     {
                       "from_user": {"userId": str, "name": str},
                       "to_user":   {"userId": str, "name": str},
                       "amount":    float,
                       "status":    "completed"
                     }

    Returns:
        List of simplified transactions:
        [{"from_user": {...}, "to_user": {...}, "amount": float}]
    """
    net: dict[str, float] = defaultdict(float)
    names: dict[str, str] = {}

    for expense in expenses:
        payer = expense["paid_by"]
        payer_id = payer["userId"]
        names[payer_id] = payer["name"]
        net[payer_id] += float(expense["amount"])

        for split in expense.get("splits", []):
            uid = split["userId"]
            names[uid] = split["name"]
            net[uid] -= float(split["amount"])

    for s in settlements:
        if s.get("status") != "completed":
            continue
        from_uid = s["from_user"]["userId"]
        to_uid = s["to_user"]["userId"]
        amount = float(s["amount"])
        names[from_uid] = s["from_user"]["name"]
        names[to_uid] = s["to_user"]["name"]
        net[from_uid] += amount   # debtor paid → less negative
        net[to_uid]   -= amount   # creditor received → less positive

    creditors: list[list] = []  # [amount, userId]
    debtors:   list[list] = []  # [amount, userId]  (stored positive)

    for uid, balance in net.items():
        rounded = round(balance, 2)
        if rounded > 0.01:
            creditors.append([rounded, uid])
        elif rounded < -0.01:
            debtors.append([-rounded, uid])

    transactions: list[dict] = []

    while debtors and creditors:
        debtors.sort(reverse=True)
        creditors.sort(reverse=True)

        debtor_amt, debtor_id   = debtors[0]
        creditor_amt, creditor_id = creditors[0]

        settle = round(min(debtor_amt, creditor_amt), 2)

        if settle > 0:
            transactions.append(
                {
                    "from_user": {"userId": debtor_id,   "name": names.get(debtor_id, debtor_id)},
                    "to_user":   {"userId": creditor_id, "name": names.get(creditor_id, creditor_id)},
                    "amount":    settle,
                }
            )

        debtors[0][0]   = round(debtor_amt   - settle, 2)
        creditors[0][0] = round(creditor_amt - settle, 2)

        if debtors[0][0]   < 0.01:
            debtors.pop(0)
        if creditors[0][0] < 0.01:
            creditors.pop(0)

    return transactions


def get_user_net_balance(
    user_id: str,
    expenses: list[dict],
    settlements: list[dict],
) -> float:
    """
    Returns the net balance for a single user across all given expenses.
    Positive = owed by others, Negative = owes others.
    """
    net: dict[str, float] = defaultdict(float)

    for expense in expenses:
        payer_id = expense["paid_by"]["userId"]
        net[payer_id] += float(expense["amount"])
        for split in expense.get("splits", []):
            net[split["userId"]] -= float(split["amount"])

    for s in settlements:
        if s.get("status") != "completed":
            continue
        net[s["from_user"]["userId"]] += float(s["amount"])
        net[s["to_user"]["userId"]]   -= float(s["amount"])

    return round(net.get(user_id, 0.0), 2)
