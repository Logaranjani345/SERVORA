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
    seed_marketplace_defaults(db)


def seed_marketplace_defaults(db: Database) -> None:
    """Seed core categories and initial public catalog items if collections are empty."""
    from models.service import DEFAULT_CATEGORIES
    from models.user import utc_now_iso

    now = utc_now_iso()
    if db.categories.count_documents({}, limit=1) == 0:
        for cat in DEFAULT_CATEGORIES:
            db.categories.update_one(
                {"slug": cat["slug"]},
                {"$setOnInsert": {**cat, "created_at": now, "updated_at": now}},
                upsert=True,
            )

    if db.services.count_documents({}, limit=1) == 0 and db.merchants.count_documents({}, limit=1) == 0:
        catalog_merchants = [
            {
                "business_name": "ClearSpace Home Care",
                "primary_category": "Home Cleaning",
                "service_area": "Austin North & Central",
                "bio": "Checklist-driven residential cleaning teams using eco-safe products.",
                "profile_image": "/src/assets/images/service_home_cleaning_1796378301143.jpg",
                "is_verified": True,
                "services": [
                    {
                        "title": "Deep Kitchen & Living Space Clean",
                        "category_slug": "home-cleaning",
                        "category_name": "Home Cleaning",
                        "short_description": "Thorough sanitization of countertops, appliances, floors, and bathrooms.",
                        "description": "Complete residential deep clean covering kitchen degreasing, bath descaling, baseboard wiping, and floor vacuuming/mopping with non-toxic supplies.",
                        "price": 75.0,
                        "duration_minutes": 120,
                        "service_area": "Austin North & Central",
                        "availability_days": ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
                        "time_slots": ["09:00", "11:30", "14:00", "16:30"],
                        "images": ["/src/assets/images/service_home_cleaning_1796378301143.jpg"],
                        "rating_avg": 4.9,
                        "review_count": 28,
                    }
                ],
            },
            {
                "business_name": "VoltCraft Residential",
                "primary_category": "Electrical Services",
                "service_area": "Central Metro & Southside",
                "bio": "Licensed residential electricians specializing in diagnostics and safe installations.",
                "profile_image": "/src/assets/images/service_electrical_repair_1796378301249.jpg",
                "is_verified": True,
                "services": [
                    {
                        "title": "Home Circuit & Panel Safety Inspection",
                        "category_slug": "electrical-services",
                        "category_name": "Electrical Services",
                        "short_description": "Multimeter load testing, breaker checks, and GFCI outlet verification.",
                        "description": "Full diagnostic inspection of residential electrical panels, tripping breakers, and outlet grounding performed by a licensed technician.",
                        "price": 90.0,
                        "duration_minutes": 90,
                        "service_area": "Central Metro & Southside",
                        "availability_days": ["Mon", "Tue", "Wed", "Thu", "Fri"],
                        "time_slots": ["08:30", "10:30", "13:30", "15:30"],
                        "images": ["/src/assets/images/service_electrical_repair_1796378301249.jpg"],
                        "rating_avg": 4.8,
                        "review_count": 19,
                    }
                ],
            },
            {
                "business_name": "Linen & Still Studio",
                "primary_category": "Beauty and Wellness",
                "service_area": "Westbrook & Downtown",
                "bio": "Calm in-home skincare, facial treatments, and restorative grooming sessions.",
                "profile_image": "/src/assets/images/service_beauty_wellness_1796378301373.jpg",
                "is_verified": True,
                "services": [
                    {
                        "title": "Restorative At-Home Facial & Scalp Care",
                        "category_slug": "beauty-wellness",
                        "category_name": "Beauty and Wellness",
                        "short_description": "Botanical skincare ritual brought directly to your home with fresh linens.",
                        "description": "60-minute customized facial cleansing, botanical hydration mask, and stress-relief massage performed in your home.",
                        "price": 80.0,
                        "duration_minutes": 60,
                        "service_area": "Westbrook & Downtown",
                        "availability_days": ["Wed", "Thu", "Fri", "Sat", "Sun"],
                        "time_slots": ["10:00", "12:00", "15:00", "17:30"],
                        "images": ["/src/assets/images/service_beauty_wellness_1796378301373.jpg"],
                        "rating_avg": 4.9,
                        "review_count": 34,
                    }
                ],
            },
        ]
        for entry in catalog_merchants:
            svcs = entry.pop("services")
            m_res = db.merchants.insert_one({**entry, "user_id": None, "created_at": now, "updated_at": now})
            for svc in svcs:
                db.services.insert_one(
                    {
                        **svc,
                        "merchant_id": m_res.inserted_id,
                        "is_active": True,
                        "created_at": now,
                        "updated_at": now,
                    }
                )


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
