"""
utils/parser.py
Rule-based Natural Language Processing engine to parse expense sentences.
Handles amounts, descriptions, categories, payers, split types, and split participants.
"""
import re

CATEGORIES_KEYWORDS = {
    "Food": ["food", "chai", "coffee", "dinner", "lunch", "breakfast", "pizza", "hotel", "restaurant", "cafe", "tea", "burger", "biryani", "snack", "snacks"],
    "Travel": ["travel", "diesel", "petrol", "cab", "taxi", "auto", "uber", "ola", "flight", "train", "bus", "fuel", "car", "bike"],
    "Rent": ["rent", "room", "stay", "flat", "pg", "accommodation", "hostel", "villa"],
    "Utilities": ["electricity", "wifi", "water", "eb", "recharge", "bill", "power"],
    "Entertainment": ["netflix", "movie", "hotstar", "spotify", "prime", "show", "cinema", "club", "drinks", "party"],
}

def parse_expense_text(text: str, members: list[dict]) -> dict:
    text_lower = text.lower().strip()
    
    amount = 0.0
    amount_match = re.search(r'(?:rs\.?|inr|rupees|₹)?\s*(\d+(?:\.\d{1,2})?)', text_lower)
    if amount_match:
        amount = float(amount_match.group(1))
    
    paid_by_name = None
    payer_patterns = [
        r'(\w+)\s+(?:paid|spent|gave|contributed)',
        r'paid\s+by\s+(\w+)',
        r'spent\s+by\s+(\w+)'
    ]
    for pattern in payer_patterns:
        match = re.search(pattern, text_lower)
        if match:
            potential_name = match.group(1).strip()
            for m in members:
                if m["name"].lower() == potential_name:
                    paid_by_name = m["name"]
                    break
            if paid_by_name:
                break
                
    if not paid_by_name:
        for m in members:
            m_name_lower = m["name"].lower()
            if m_name_lower in text_lower:
                paid_by_name = m["name"]
                break

    description = "Expense"
    desc_match = re.search(r'(?:for|on)\s+([\w\s]+?)(?:\s+split|\s+between|\s+among|\s+amounting|\s+paid|\s+rs|\s+₹|\d|$)', text_lower)
    if desc_match:
        desc_val = desc_match.group(1).strip()
        desc_val = re.sub(r'\b(?:the|a|an|some)\b', '', desc_val).strip()
        if desc_val:
            description = desc_val.capitalize()
    
    if description == "Expense":
        words_before_num = text_lower.split(str(int(amount)) if amount > 0 else "")[0].strip()
        words = [w for w in re.split(r'\W+', words_before_num) if w]
        ignore_words = ["paid", "spent", "gave", "contributed", "rs", "inr", "rupees"] + [m["name"].lower() for m in members]
        filtered_words = [w for w in words if w not in ignore_words]
        if filtered_words:
            description = filtered_words[-1].capitalize()

    category = "Other"
    found_category = False
    for cat, keywords in CATEGORIES_KEYWORDS.items():
        for kw in keywords:
            if kw in text_lower:
                category = cat
                found_category = True
                break
        if found_category:
            break
            
    split_type = "equal"
    if any(k in text_lower for k in ["percent", "%", "percentage"]):
        split_type = "percentage"
    elif any(k in text_lower for k in ["exact", "rupee", "amount"]):
        split_type = "exact"
    elif any(k in text_lower for k in ["share", "shares"]):
        split_type = "shares"

    split_members = []
    split_section = re.search(r'(?:between|among|including|with)\s+([\w\s,]+)', text_lower)
    if split_section:
        names_text = split_section.group(1)
        for m in members:
            if m["name"].lower() in names_text:
                split_members.append(m["name"])
                
    if not split_members:
        for m in members:
            if m["name"].lower() in text_lower:
                split_members.append(m["name"])
                
    if not split_members:
        split_members = [m["name"] for m in members]
        
    return {
        "description": description,
        "amount": amount,
        "paid_by_name": paid_by_name or (members[0]["name"] if members else "Rahul"),
        "split_type": split_type,
        "members": split_members,
        "category": category
    }
