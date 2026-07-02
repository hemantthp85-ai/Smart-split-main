"""
utils/upi_helper.py
Generates UPI deep-link payment URLs.
"""
import re
from typing import Optional
from urllib.parse import quote

def get_upi_id(name: str) -> str:
    """Returns mock UPI ID: firstname.lower()@upi"""
    return f"{name.strip().lower().replace(' ', '.')}@upi"

def generate_upi_link(
    to_name: str,
    amount: float,
    upi_id: Optional[str] = None,
    to_upi_id: Optional[str] = None,
    note: str = "SplitSmart Settlement",
) -> str:
    target_upi = to_upi_id or upi_id or f"{to_name.strip().lower().replace(' ', '.')}@upi"
    target_upi = target_upi.lower().strip()
    if not re.match(r'^[a-zA-Z0-9._-]+@[a-zA-Z0-9]+$', target_upi):
        return None
    
    if amount == int(amount):
        formatted_amount = str(int(amount))   # "1125" not "1125.00"
    else:
        formatted_amount = f"{amount:.2f}"    # "1125.50"
    
    clean_name = re.sub(r'[^a-zA-Z0-9 ]', '', to_name).strip()[:50]
    
    clean_note = "SplitSmart Settlement"
    
    pa = quote(target_upi, safe='')
    pn = quote(clean_name, safe='')
    am = formatted_amount
    tn = quote(clean_note, safe='')
    cu = "INR"
    
    return f"upi://pay?pa={pa}&pn={pn}&am={am}&tn={tn}&cu={cu}"
