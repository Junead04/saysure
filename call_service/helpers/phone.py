def normalize_msisdn(raw: str) -> str:
    """Normalize a phone number to canonical E.164 form (+91 for India).

    Exotel may deliver numbers as ``0XXXXXXXXXX``, bare 10 digits, ``91…`` or
    ``+91…`` — DB rows are stored E.164, and ``get_agent_config`` is an exact
    string match, so every DB write AND lookup must go through this helper.

    Duplicated in the backend (same pattern as encryption.py) — keep in sync.

    Rules:
    - strip spaces/dashes/parens
    - leading "+"              -> keep as-is
    - leading "00"             -> replace with "+"
    - leading "0" + 10 digits  -> "+91" + last 10 digits
    - bare 10 digits           -> "+91" + digits
    - 12 digits starting "91"  -> "+" + digits
    - anything else            -> returned stripped but otherwise unchanged
    """
    if not raw:
        return raw
    s = raw.strip()
    for ch in (" ", "-", "(", ")"):
        s = s.replace(ch, "")
    if s.startswith("+"):
        return s
    if s.startswith("00"):
        return "+" + s[2:]
    if s.startswith("0") and len(s) == 11 and s.isdigit():
        return "+91" + s[-10:]
    if len(s) == 10 and s.isdigit():
        return "+91" + s
    if len(s) == 12 and s.isdigit() and s.startswith("91"):
        return "+" + s
    return s
