from typing import Any, Dict, List, Optional, Tuple
from models.user import clean_text, utc_now_iso

DEFAULT_CATEGORIES = [
    {
        "slug": "home-cleaning",
        "name": "Home Cleaning",
        "description": "Deep kitchen, bathroom, move-out, and scheduled home upkeep.",
        "icon": "sparkles",
        "is_active": True,
    },
    {
        "slug": "plumbing",
        "name": "Plumbing",
        "description": "Leak detection, pipe fitting, fixture replacement, and drain care.",
        "icon": "wrench",
        "is_active": True,
    },
    {
        "slug": "electrical-services",
        "name": "Electrical Services",
        "description": "Circuit diagnostics, panel upgrades, lighting, and wiring safety.",
        "icon": "bolt",
        "is_active": True,
    },
    {
        "slug": "appliance-repair",
        "name": "Appliance Repair",
        "description": "Washer, refrigerator, oven, and HVAC unit diagnostics and repair.",
        "icon": "cog",
        "is_active": True,
    },
    {
        "slug": "beauty-wellness",
        "name": "Beauty and Wellness",
        "description": "At-home grooming, skincare, salon styling, and therapeutic massage.",
        "icon": "heart",
        "is_active": True,
    },
    {
        "slug": "painting",
        "name": "Painting",
        "description": "Interior wall prep, exterior coatings, and detailed trim finishes.",
        "icon": "brush",
        "is_active": True,
    },
    {
        "slug": "moving-services",
        "name": "Moving Services",
        "description": "Careful packing, local home relocations, and furniture transport.",
        "icon": "truck",
        "is_active": True,
    },
    {
        "slug": "computer-tech-support",
        "name": "Computer and Technical Support",
        "description": "Workstation setup, network troubleshooting, and hardware repair.",
        "icon": "laptop",
        "is_active": True,
    },
    {
        "slug": "personal-consultations",
        "name": "Personal Consultations",
        "description": "One-on-one home planning, tutoring, fitness, and advisory sessions.",
        "icon": "chat",
        "is_active": True,
    },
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
        try:
            price = float(data.get("price"))
        except (TypeError, ValueError):
            return None, "Price must be a valid number."
        if price <= 0 or price > 100000:
            return None, "Price must be between 1 and 100,000."
        cleaned["price"] = round(price, 2)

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
                if u.startswith("/uploads/") or u.startswith("/src/assets/images/"):
                    safe_images.append(u)
        cleaned["images"] = safe_images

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
    return {
        "id": str(service_doc["_id"]),
        "merchant_id": str(service_doc.get("merchant_id", "")),
        "title": service_doc.get("title", ""),
        "category_slug": service_doc.get("category_slug", ""),
        "category_name": category_doc.get("name", "") if category_doc else service_doc.get("category_name", ""),
        "short_description": service_doc.get("short_description", ""),
        "description": service_doc.get("description", ""),
        "price": float(service_doc.get("price", 0)),
        "duration_minutes": int(service_doc.get("duration_minutes", 60)),
        "service_area": service_doc.get("service_area", ""),
        "availability_days": service_doc.get("availability_days", []),
        "time_slots": service_doc.get("time_slots", []),
        "images": service_doc.get("images", []),
        "rating_avg": float(service_doc.get("rating_avg", 0)),
        "review_count": int(service_doc.get("review_count", 0)),
        "is_active": bool(service_doc.get("is_active", True)),
        "created_at": service_doc.get("created_at", ""),
        "updated_at": service_doc.get("updated_at", ""),
        "merchant": {
            "id": str(merchant_doc["_id"]),
            "business_name": merchant_doc.get("business_name", ""),
            "primary_category": merchant_doc.get("primary_category", ""),
            "service_area": merchant_doc.get("service_area", ""),
            "bio": merchant_doc.get("bio", ""),
            "profile_image": merchant_doc.get("profile_image", ""),
            "is_verified": bool(merchant_doc.get("is_verified", False)),
        }
        if merchant_doc
        else None,
    }
