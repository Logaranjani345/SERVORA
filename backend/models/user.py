from datetime import datetime, timezone
import re
from typing import Any, Dict, Optional, Tuple

EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
PHONE_RE = re.compile(r"^[0-9+\-\s()]{7,20}$")
ALLOWED_PUBLIC_ROLES = {"customer", "merchant"}


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def normalize_email(value: Any) -> str:
    if not isinstance(value, str):
        return ""
    return value.strip().lower()


def clean_text(value: Any, max_len: int = 160) -> str:
    if not isinstance(value, str):
        return ""
    return value.strip()[:max_len]


def validate_registration_payload(data: Any) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
    if not isinstance(data, dict):
        return None, "Invalid request payload."

    role = clean_text(data.get("role", "customer"), 20).lower()
    if role not in ALLOWED_PUBLIC_ROLES:
        return None, "Role must be either 'customer' or 'merchant'."

    full_name = clean_text(data.get("full_name"), 100)
    email = normalize_email(data.get("email"))
    phone = clean_text(data.get("phone"), 25)
    password = data.get("password")
    city = clean_text(data.get("city"), 80)

    if len(full_name) < 2:
        return None, "Full name must be at least 2 characters."
    if not EMAIL_RE.match(email):
        return None, "Please enter a valid email address."
    if not PHONE_RE.match(phone):
        return None, "Please enter a valid phone number."
    if not isinstance(password, str) or len(password) < 8:
        return None, "Password must be at least 8 characters long."

    cleaned: Dict[str, Any] = {
        "role": role,
        "full_name": full_name,
        "email": email,
        "phone": phone,
        "password": password,
        "city": city,
    }

    if role == "merchant":
        business_name = clean_text(data.get("business_name"), 120)
        primary_category = clean_text(data.get("primary_category"), 80)
        service_area = clean_text(data.get("service_area") or city, 100)
        if len(business_name) < 2:
            return None, "Business name is required for merchant registration."
        if len(primary_category) < 2:
            return None, "Primary service category is required for merchants."
        cleaned["business_name"] = business_name
        cleaned["primary_category"] = primary_category
        cleaned["service_area"] = service_area

    return cleaned, None


def sanitize_user_doc(user_doc: Dict[str, Any], merchant_doc: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    result: Dict[str, Any] = {
        "id": str(user_doc["_id"]),
        "full_name": user_doc.get("full_name", ""),
        "email": user_doc.get("email", ""),
        "phone": user_doc.get("phone", ""),
        "city": user_doc.get("city", ""),
        "role": user_doc.get("role", "customer"),
        "is_active": bool(user_doc.get("is_active", True)),
        "created_at": user_doc.get("created_at", ""),
    }
    if merchant_doc:
        result["merchant_profile"] = {
            "id": str(merchant_doc["_id"]),
            "business_name": merchant_doc.get("business_name", ""),
            "primary_category": merchant_doc.get("primary_category", ""),
            "service_area": merchant_doc.get("service_area", ""),
            "bio": merchant_doc.get("bio", ""),
            "is_verified": bool(merchant_doc.get("is_verified", False)),
        }
    return result
