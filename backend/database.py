from typing import Optional, Tuple
from pymongo import MongoClient, ASCENDING
from pymongo.database import Database
from pymongo.errors import PyMongoError

from config import Config

_client: Optional[MongoClient] = None
_db: Optional[Database] = None


def init_db() -> Tuple[Optional[Database], Optional[str]]:
    """Initialize MongoDB Atlas connection and ensure Phase 1 indexes."""
    global _client, _db

    if not Config.MONGODB_URI:
        return None, "MONGODB_URI is not configured in environment variables."

    try:
        _client = MongoClient(
            Config.MONGODB_URI,
            serverSelectionTimeoutMS=5000,
            connectTimeoutMS=5000,
        )
        _client.admin.command("ping")
        _db = _client[Config.MONGODB_DB_NAME]
        ensure_indexes(_db)
        return _db, None
    except PyMongoError as exc:
        _client = None
        _db = None
        return None, f"MongoDB connection failed: {str(exc)}"


def get_db() -> Optional[Database]:
    """Return active database instance or attempt initialization once."""
    global _db
    if _db is not None:
        return _db
    db, _ = init_db()
    return db


def ensure_indexes(db: Database) -> None:
    """Create required unique and query indexes for Phase 1, 2 & 3 collections."""
    db.users.create_index([("email", ASCENDING)], unique=True, name="uniq_user_email")
    db.users.create_index([("role", ASCENDING)], name="idx_user_role")
    db.merchants.create_index([("user_id", ASCENDING)], name="idx_merchant_user")
    db.categories.create_index([("slug", ASCENDING)], unique=True, name="uniq_category_slug")
    db.services.create_index([("merchant_id", ASCENDING)], name="idx_service_merchant")
    db.services.create_index([("category_slug", ASCENDING)], name="idx_service_category")
    db.bookings.create_index([("booking_reference", ASCENDING)], unique=True, name="uniq_booking_ref")
    db.bookings.create_index([("customer_id", ASCENDING)], name="idx_booking_customer")
    db.bookings.create_index([("merchant_id", ASCENDING)], name="idx_booking_merchant")
    db.appointments.create_index([("merchant_id", ASCENDING), ("appointment_date", ASCENDING)], name="idx_appt_slot")
    db.payments.create_index([("order_id", ASCENDING)], unique=True, name="uniq_payment_order")
    db.favourites.create_index([("customer_id", ASCENDING), ("service_id", ASCENDING)], unique=True, name="uniq_fav")
    db.reviews.create_index([("booking_id", ASCENDING)], unique=True, name="uniq_review_booking")
    db.reviews.create_index([("service_id", ASCENDING)], name="idx_review_service")
    db.notifications.create_index([("user_id", ASCENDING), ("created_at", ASCENDING)], name="idx_notif_user")
    db.reports.create_index([("status", ASCENDING)], name="idx_report_status")
    db.event_enquiries.create_index([("merchant_id", ASCENDING), ("created_at", ASCENDING)], name="idx_event_enquiry_merchant")
    db.event_enquiries.create_index([("customer_id", ASCENDING), ("created_at", ASCENDING)], name="idx_event_enquiry_customer")
    seed_marketplace_defaults(db)


def seed_marketplace_defaults(db: Database) -> None:
    """Seed core categories and initial public catalog items if collections are empty."""
    from models.service import DEFAULT_CATEGORIES, SERVICE_CATALOG
    from models.user import utc_now_iso

    now = utc_now_iso()
    for category in DEFAULT_CATEGORIES:
        db.categories.update_one(
            {"slug": category["slug"]},
            {
                "$set": {
                    "name": category["name"],
                    "description": category["description"],
                    "icon": category["icon"],
                    "updated_at": now,
                },
                "$setOnInsert": {"is_active": True, "created_at": now},
            },
            upsert=True,
        )

    legacy_targets = {
        "Deep Kitchen & Living Space Clean": ("home-cleaning", "Deep Cleaning"),
        "Home Circuit & Panel Safety Inspection": ("electrical-services", "Wiring and Electrical Repair"),
        "Restorative At-Home Facial & Scalp Care": ("beauty-wellness", "Facial and Skincare"),
    }
    for service in db.services.find():
        target = legacy_targets.get(service.get("title", ""))
        merchant = db.merchants.find_one({"_id": service.get("merchant_id")})
        if target and merchant and not merchant.get("user_id"):
            category = next((item for item in SERVICE_CATALOG["categories"] if item["slug"] == target[0]), None)
            catalog_item = next((item for item in category["services"] if item["name"] == target[1]), None) if category else None
            if category and catalog_item:
                title = catalog_item["name"]
                db.services.update_one(
                    {"_id": service["_id"]},
                    {
                        "$set": {
                            "title": title,
                            "category_slug": category["slug"],
                            "category_name": category["name"],
                            "short_description": f"{title} from local professionals in {SERVICE_CATALOG['service_area']}.",
                            "description": f"{category['description']} This {title.lower()} package is offered in {SERVICE_CATALOG['service_area']}. Confirm the scope and materials with the provider before work begins.",
                            "price": catalog_item["price_inr"],
                            "currency": "INR",
                            "pricing_type": "fixed",
                            "price_review_required": False,
                            "duration_minutes": catalog_item["duration_minutes"],
                            "service_area": SERVICE_CATALOG["service_area"],
                            "image_url": catalog_item["image_url"],
                            "animation_url": catalog_item["animation_url"],
                            "image_alt": catalog_item["image_alt"],
                            "images": [catalog_item["image_url"]],
                            "updated_at": now,
                        }
                    },
                )
                db.merchants.update_one(
                    {"_id": merchant["_id"]},
                    {"$set": {"catalog_category_slug": category["slug"], "service_area": SERVICE_CATALOG["service_area"]}},
                )
                continue
        if service.get("currency") != "INR" and service.get("price_review_required") is not True:
            db.services.update_one(
                {"_id": service["_id"]},
                {"$set": {"price_review_required": True}},
            )

    db.bookings.update_many(
        {"currency": {"$ne": "INR"}, "currency_review_required": {"$ne": True}},
        {"$set": {"currency_review_required": True}},
    )
    db.payments.update_many(
        {"currency": {"$ne": "INR"}, "currency_review_required": {"$ne": True}},
        {"$set": {"currency_review_required": True}},
    )

    merchants_by_category = {
        merchant.get("catalog_category_slug"): merchant
        for merchant in db.merchants.find({"user_id": None, "catalog_category_slug": {"$exists": True}})
    }
    service_keys = {
        (service.get("category_slug"), service.get("title"))
        for service in db.services.find({}, {"category_slug": 1, "title": 1})
    }
    for category in SERVICE_CATALOG["categories"]:
        merchant = merchants_by_category.get(category["slug"])
        missing_items = [
            item for item in category["services"]
            if (category["slug"], item["name"]) not in service_keys
        ]
        if not merchant and missing_items:
            merchant_result = db.merchants.insert_one(
                {
                    "user_id": None,
                    "business_name": f"Sample {category['name']} Provider",
                    "primary_category": category["name"],
                    "service_area": SERVICE_CATALOG["service_area"],
                    "bio": f"Sample marketplace listing for {category['name'].lower()} in {SERVICE_CATALOG['service_area']}.",
                    "profile_image": category["image"],
                    "is_verified": False,
                    "healthcare_credentials_verified": False,
                    "catalog_category_slug": category["slug"],
                    "created_at": now,
                    "updated_at": now,
                }
            )
            merchant = {"_id": merchant_result.inserted_id}
            merchants_by_category[category["slug"]] = merchant
        if not merchant:
            continue
        for item in category["services"]:
            service_key = (category["slug"], item["name"])
            existing_demo_service = db.services.find_one(
                {
                    "merchant_id": merchant["_id"],
                    "category_slug": category["slug"],
                    "title": item["name"],
                }
            )
            if existing_demo_service:
                if (
                    existing_demo_service.get("image_url") != item["image_url"]
                    or existing_demo_service.get("animation_url") != item["animation_url"]
                    or not existing_demo_service.get("images")
                    or existing_demo_service["images"][0] != item["image_url"]
                ):
                    db.services.update_one(
                        {"_id": existing_demo_service["_id"]},
                        {
                            "$set": {
                                "image_url": item["image_url"],
                                "animation_url": item["animation_url"],
                                "image_alt": item["image_alt"],
                                "images": [item["image_url"]],
                                "updated_at": now,
                            }
                        },
                    )
                continue
            if service_key in service_keys:
                continue
            title = item["name"]
            if category["slug"] == "healthcare-services":
                description = (
                    f"{title} is a non-emergency, at-home healthcare service. Provider qualifications must be "
                    "verified by SERVORA before appointment requests are accepted. This listing is not for emergency care."
                )
            elif category["slug"] == "events-and-celebrations":
                description = (
                    f"{title} package in {SERVICE_CATALOG['service_area']}. This indicative starting price is not a final quote; "
                    "share your event date, location, guest count, and requirements to request final pricing."
                )
            else:
                description = (
                    f"{category['description']} This {title.lower()} package is offered in {SERVICE_CATALOG['service_area']}. "
                    "Confirm the scope and any material costs with the provider before work begins."
                )
            db.services.insert_one(
                {
                    "merchant_id": merchant["_id"],
                    "title": title,
                    "category_slug": category["slug"],
                    "category_name": category["name"],
                    "short_description": f"{title} from local professionals in {SERVICE_CATALOG['service_area']}.",
                    "description": description,
                    "price": item["price_inr"],
                    "currency": "INR",
                    "pricing_type": "quote" if category["slug"] == "events-and-celebrations" else "fixed",
                    "price_review_required": False,
                    "duration_minutes": item["duration_minutes"],
                    "service_area": SERVICE_CATALOG["service_area"],
                    "availability_days": ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
                    "time_slots": ["09:00", "11:00", "14:00", "16:00"],
                    "image_url": item["image_url"],
                    "animation_url": item["animation_url"],
                    "image_alt": item["image_alt"],
                    "images": [item["image_url"]],
                    "rating_avg": 0.0,
                    "review_count": 0,
                    "is_active": True,
                    "created_at": now,
                    "updated_at": now,
                }
            )
            service_keys.add(service_key)


def check_db_health() -> dict:
    """Verify live MongoDB Atlas connectivity for health checks."""
    if not Config.MONGODB_URI:
        return {
            "connected": False,
            "mode": "unconfigured",
            "database": Config.MONGODB_DB_NAME,
            "detail": "Set MONGODB_URI in environment secrets to connect MongoDB Atlas.",
        }

    try:
        db = get_db()
        if db is None or _client is None:
            _, err = init_db()
            return {
                "connected": False,
                "mode": "error",
                "database": Config.MONGODB_DB_NAME,
                "detail": err or "Unable to connect to MongoDB Atlas.",
            }
        _client.admin.command("ping")
        return {
            "connected": True,
            "mode": "mongodb-atlas",
            "database": Config.MONGODB_DB_NAME,
            "detail": "Connected to MongoDB Atlas.",
        }
    except PyMongoError as exc:
        return {
            "connected": False,
            "mode": "error",
            "database": Config.MONGODB_DB_NAME,
            "detail": str(exc),
        }
