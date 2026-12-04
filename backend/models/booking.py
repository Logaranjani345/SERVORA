from datetime import datetime
import secrets
from typing import Any, Dict, Optional, Tuple
from models.user import clean_text

BOOKING_STATUSES = {"pending", "confirmed", "rejected", "in_progress", "completed", "cancelled"}
LOCATION_ASSISTANCE_STATUSES = [
    "Not Requested",
    "Call Requested",
    "Contacted",
    "Location Confirmed",
]

VALID_TRANSITIONS = {
    "pending": {"confirmed", "rejected"},
    "confirmed": {"in_progress", "completed", "rejected"},
    "in_progress": {"completed"},
    "completed": set(),
    "rejected": set(),
    "cancelled": set(),
}

WEEKDAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]


def generate_booking_reference() -> str:
    date_part = datetime.utcnow().strftime("%Y%m%d")
    rand_part = secrets.token_hex(3).upper()
    return f"SRV-{date_part}-{rand_part}"


def weekday_for_iso_date(date_str: str) -> Optional[str]:
    try:
        dt = datetime.strptime(date_str, "%Y-%m-%d")
        return WEEKDAY_NAMES[dt.weekday()]
    except ValueError:
        return None


def validate_location_payload(data: Any) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
    if not isinstance(data, dict):
        return None, "Location details are required."

    address = clean_text(data.get("address"), 240)
    landmark = clean_text(data.get("landmark"), 140)
    directions = clean_text(data.get("directions"), 400)
    request_call = bool(data.get("request_call", False))

    lat = data.get("latitude")
    lng = data.get("longitude")
    coords: Optional[Dict[str, float]] = None
    if lat is not None and lng is not None and lat != "" and lng != "":
        try:
            lat_f = float(lat)
            lng_f = float(lng)
            if -90.0 <= lat_f <= 90.0 and -180.0 <= lng_f <= 180.0:
                coords = {"latitude": round(lat_f, 6), "longitude": round(lng_f, 6)}
            else:
                return None, "Shared coordinates are out of valid range."
        except (TypeError, ValueError):
            return None, "Invalid coordinates provided."

    if len(address) < 5 and not coords and len(landmark) < 3:
        return None, "Please enter a street address, nearby landmark, or share your location."

    return {
        "address": address,
        "landmark": landmark,
        "directions": directions,
        "coordinates": coords,
        "request_call": request_call,
        "assistance_status": "Call Requested" if request_call else "Not Requested",
        "clarified_location": "",
    }, None


def sanitize_booking_doc(
    booking_doc: Dict[str, Any],
    include_customer_phone: bool = False,
) -> Dict[str, Any]:
    customer_info = {
        "id": str(booking_doc.get("customer_id", "")),
        "full_name": booking_doc.get("customer_name", ""),
    }
    if include_customer_phone:
        customer_info["phone"] = booking_doc.get("customer_phone", "")

    return {
        "id": str(booking_doc["_id"]),
        "booking_reference": booking_doc.get("booking_reference", ""),
        "service_id": str(booking_doc.get("service_id", "")),
        "service_title": booking_doc.get("service_title", ""),
        "merchant_id": str(booking_doc.get("merchant_id", "")),
        "merchant_name": booking_doc.get("merchant_name", ""),
        "customer": customer_info,
        "quantity": int(booking_doc.get("quantity", 1)),
        "unit_price": float(booking_doc.get("unit_price", 0)),
        "total_amount": float(booking_doc.get("total_amount", 0)),
        "currency": "INR" if booking_doc.get("currency") == "INR" else "",
        "currency_review_required": booking_doc.get("currency_review_required") is True,
        "appointment_date": booking_doc.get("appointment_date", ""),
        "appointment_time": booking_doc.get("appointment_time", ""),
        "instructions": booking_doc.get("instructions", ""),
        "location": booking_doc.get("location", {}),
        "location_assistance_status": booking_doc.get("location_assistance_status", "Not Requested"),
        "clarified_location": booking_doc.get("clarified_location", ""),
        "payment_status": booking_doc.get("payment_status", "pending"),
        "payment_mode": booking_doc.get("payment_mode", "test-checkout"),
        "booking_status": booking_doc.get("booking_status", "pending"),
        "created_at": booking_doc.get("created_at", ""),
        "updated_at": booking_doc.get("updated_at", ""),
    }
