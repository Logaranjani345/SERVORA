import re
from typing import Any, Dict, Optional
from models.user import clean_text, utc_now_iso


def slugify_category(name: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", clean_text(name, 80).lower()).strip("-")
    return slug[:60]


def sanitize_review_doc(doc: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "id": str(doc["_id"]),
        "booking_id": str(doc.get("booking_id", "")),
        "service_id": str(doc.get("service_id", "")),
        "service_title": doc.get("service_title", ""),
        "merchant_id": str(doc.get("merchant_id", "")),
        "customer_id": str(doc.get("customer_id", "")),
        "customer_name": doc.get("customer_name", "Customer"),
        "rating": int(doc.get("rating", 5)),
        "comment": doc.get("comment", ""),
        "created_at": doc.get("created_at", ""),
    }


def sanitize_notification_doc(doc: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "id": str(doc["_id"]),
        "user_id": str(doc.get("user_id", "")),
        "title": doc.get("title", ""),
        "message": doc.get("message", ""),
        "type": doc.get("type", "info"),
        "related_booking_id": str(doc.get("related_booking_id", "")),
        "is_read": bool(doc.get("is_read", False)),
        "created_at": doc.get("created_at", ""),
    }


def sanitize_report_doc(
    doc: Dict[str, Any],
    service_doc: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    return {
        "id": str(doc["_id"]),
        "service_id": str(doc.get("service_id", "")),
        "service_title": service_doc.get("title", doc.get("service_title", "")) if service_doc else doc.get("service_title", ""),
        "service_is_active": bool(service_doc.get("is_active", True)) if service_doc else True,
        "reporter_id": str(doc.get("reporter_id", "")),
        "reporter_name": doc.get("reporter_name", ""),
        "reason": doc.get("reason", ""),
        "status": doc.get("status", "open"),
        "admin_note": doc.get("admin_note", ""),
        "created_at": doc.get("created_at", ""),
        "updated_at": doc.get("updated_at", ""),
    }


def create_notification(
    db: Any,
    user_id: Any,
    title: str,
    message: str,
    notif_type: str = "booking",
    related_booking_id: Any = "",
) -> None:
    if db is None or not user_id:
        return
    db.notifications.insert_one(
        {
            "user_id": user_id,
            "title": clean_text(title, 120),
            "message": clean_text(message, 400),
            "type": clean_text(notif_type, 40),
            "related_booking_id": str(related_booking_id or ""),
            "is_read": False,
            "created_at": utc_now_iso(),
        }
    )
