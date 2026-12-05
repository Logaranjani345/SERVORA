import json
import re
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
from models.user import clean_text, utc_now_iso

_CATALOG_PATH = Path(__file__).resolve().parents[2] / "shared" / "catalog.json"
with _CATALOG_PATH.open(encoding="utf-8") as _catalog_file:
    SERVICE_CATALOG = json.load(_catalog_file)

DEFAULT_CATEGORIES = [
    {
        "slug": category["slug"],
        "name": category["name"],
        "description": category["description"],
        "icon": category["icon"],
        "is_active": True,
    }
    for category in SERVICE_CATALOG["categories"]
]

ALLOWED_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]


def validate_service_payload(data: Any, partial: bool = False) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
    if not isinstance(data, dict):
        return None, "Invalid service payload."

    cleaned: Dict[str, Any] = {}

    if not partial or "title" in data:
        title = clean_text(data.get("title"), 120)
        if len(title) < 3:
            return None, "Service title must be at least 3 characters."
        cleaned["title"] = title

    if not partial or "category_slug" in data:
        category_slug = clean_text(data.get("category_slug"), 80).lower()
        if not category_slug:
            return None, "Please select a service category."
        cleaned["category_slug"] = category_slug

    if not partial or "description" in data:
        description = clean_text(data.get("description"), 1200)
        if len(description) < 15:
            return None, "Service description must be at least 15 characters."
        cleaned["description"] = description

    if not partial or "short_description" in data:
        short_desc = clean_text(data.get("short_description"), 200)
        if not short_desc and "description" in cleaned:
            short_desc = cleaned["description"][:140]
        cleaned["short_description"] = short_desc

    if not partial or "price" in data:
        if isinstance(data.get("price"), bool):
            return None, "Price must be a valid positive INR amount."
        try:
            price = float(data.get("price"))
        except (TypeError, ValueError):
            return None, "Price must be a valid number."
        if price <= 0 or price > 1000000:
            return None, "Price must be between 1 and 1,000,000 INR."
        cleaned["price"] = round(price, 2)
        cleaned["currency"] = "INR"
        cleaned["price_review_required"] = False

    if not partial or "pricing_type" in data:
        pricing_type = clean_text(data.get("pricing_type") or "fixed", 20).lower()
        if pricing_type not in ("fixed", "quote"):
            return None, "Pricing type must be fixed or quote."
        cleaned["pricing_type"] = pricing_type

    if (
        "category_slug" in cleaned
        and "pricing_type" in cleaned
        and (cleaned["category_slug"] == "events-and-celebrations") != (cleaned["pricing_type"] == "quote")
    ):
        return None, "Event services must use quote pricing; other categories must use fixed pricing."

    if not partial or "duration_minutes" in data:
        raw_dur = data.get("duration_minutes", 60)
        try:
            duration = int(raw_dur)
        except (TypeError, ValueError):
            return None, "Duration must be a whole number of minutes."
        if duration < 15 or duration > 720:
            return None, "Duration must be between 15 and 720 minutes."
        cleaned["duration_minutes"] = duration

    if not partial or "service_area" in data:
        area = clean_text(data.get("service_area"), 100)
        if not partial and len(area) < 2:
            return None, "Service area or city is required."
        if area:
            cleaned["service_area"] = area

    if "availability_days" in data or not partial:
        raw_days = data.get("availability_days", ["Mon", "Tue", "Wed", "Thu", "Fri"])
        if not isinstance(raw_days, list):
            return None, "Availability days must be a list."
        days = [d for d in raw_days if isinstance(d, str) and d in ALLOWED_DAYS]
        if not days:
            return None, "Select at least one available day."
        cleaned["availability_days"] = days

    if "time_slots" in data or not partial:
        raw_slots = data.get("time_slots", ["09:00", "11:00", "14:00", "16:00"])
        if not isinstance(raw_slots, list):
            return None, "Time slots must be a list."
        slots = [clean_text(s, 20) for s in raw_slots if isinstance(s, str) and clean_text(s, 20)]
        if not slots:
            return None, "Provide at least one available appointment slot."
        cleaned["time_slots"] = slots[:12]

    if "images" in data or not partial:
        raw_images = data.get("images", [])
        if not isinstance(raw_images, list):
            return None, "Images must be a list of URLs."
        safe_images: List[str] = []
        for url in raw_images[:5]:
            if isinstance(url, str):
                u = url.strip()
                if (
                    u.startswith("/uploads/")
                    or u.startswith("/src/assets/images/")
                    or re.fullmatch(
                        r"/src/assets/illustrations/services/[a-z0-9-]+-(?:animated|static)\.svg",
                        u,
                        re.IGNORECASE,
                    )
                ):
                    safe_images.append(u)
        if not safe_images:
            return None, "Upload at least one photo for this service."
        cleaned["images"] = safe_images
        cleaned["image_url"] = safe_images[0] if safe_images else ""
        if cleaned.get("title"):
            cleaned["image_alt"] = cleaned["title"]
        elif isinstance(data.get("image_alt"), str):
            cleaned["image_alt"] = clean_text(data["image_alt"], 180)

    if "animation_url" in data or not partial:
        animation_url = data.get("animation_url", "")
        if not isinstance(animation_url, str):
            return None, "Animation URL must be a string."
        animation_url = animation_url.strip()
        is_local_illustration = re.fullmatch(
            r"/src/assets/illustrations/services/[a-z0-9-]+-(?:animated|static)\.svg",
            animation_url,
            re.IGNORECASE,
        )
        is_uploaded_webp = re.fullmatch(r"/uploads/[a-z0-9_-]+\.webp", animation_url, re.IGNORECASE)
        if animation_url and not (is_local_illustration or is_uploaded_webp):
            return None, "Animation must be an approved local SVG illustration or uploaded WebP."
        cleaned["animation_url"] = animation_url

    if "is_active" in data:
        cleaned["is_active"] = bool(data.get("is_active"))
    elif not partial:
        cleaned["is_active"] = True

    cleaned["updated_at"] = utc_now_iso()
    return cleaned, None


def sanitize_service_doc(
    service_doc: Dict[str, Any],
    merchant_doc: Optional[Dict[str, Any]] = None,
    category_doc: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    images = service_doc.get("images")
    if not isinstance(images, list):
        images = []
    return {
        "id": str(service_doc["_id"]),
        "merchant_id": str(service_doc.get("merchant_id", "")),
        "title": service_doc.get("title", ""),
        "category_slug": service_doc.get("category_slug", ""),
        "category_name": category_doc.get("name", "") if category_doc else service_doc.get("category_name", ""),
        "short_description": service_doc.get("short_description", ""),
        "description": service_doc.get("description", ""),
        "price": float(service_doc.get("price", 0)),
        "currency": "INR" if service_doc.get("currency") == "INR" else "",
        "pricing_type": "quote" if service_doc.get("pricing_type") == "quote" else "fixed",
        "price_review_required": service_doc.get("price_review_required") is True,
        "duration_minutes": int(service_doc.get("duration_minutes", 60)),
        "service_area": service_doc.get("service_area", ""),
        "availability_days": service_doc.get("availability_days", []),
        "time_slots": service_doc.get("time_slots", []),
        "images": images,
        "image_url": service_doc.get("image_url") or (images[0] if images else ""),
        "animation_url": service_doc.get("animation_url", ""),
        "image_alt": service_doc.get("image_alt") or service_doc.get("title", "Service"),
        "rating_avg": float(service_doc.get("rating_avg", 0)),
        "review_count": int(service_doc.get("review_count", 0)),
        "is_active": bool(service_doc.get("is_active", True)),
        "created_at": service_doc.get("created_at", ""),
        "updated_at": service_doc.get("updated_at", ""),
        "merchant": (
            {
                "id": str(merchant_doc["_id"]),
                "business_name": merchant_doc.get("business_name", ""),
                "primary_category": merchant_doc.get("primary_category", ""),
                "service_area": merchant_doc.get("service_area", ""),
                "bio": merchant_doc.get("bio", ""),
                "profile_image": merchant_doc.get("profile_image", ""),
                "is_verified": bool(merchant_doc.get("is_verified", False)),
                "healthcare_credentials_verified": bool(merchant_doc.get("healthcare_credentials_verified", False)),
                "professional_credentials": (
                    merchant_doc.get("professional_credentials", [])
                    if merchant_doc.get("healthcare_credentials_verified") is True
                    and isinstance(merchant_doc.get("professional_credentials"), list)
                    else []
                ),
            }
            if merchant_doc
            else None
        ),
    }


def service_booking_error(
    service_doc: Dict[str, Any],
    merchant_doc: Optional[Dict[str, Any]] = None,
) -> Optional[str]:
    if service_doc.get("price_review_required") is True or service_doc.get("currency") != "INR":
        return "This legacy service price must be confirmed in INR by its merchant before booking."
    if service_doc.get("pricing_type") == "quote" or service_doc.get("category_slug") == "events-and-celebrations":
        return "This event listing requires a quote enquiry and cannot be paid for through standard checkout."
    if (
        service_doc.get("category_slug") == "healthcare-services"
        and (merchant_doc or {}).get("healthcare_credentials_verified") is not True
    ):
        return "Healthcare appointment requests are unavailable until provider qualifications are verified by SERVORA."
    return None
