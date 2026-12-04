from bson import ObjectId
from flask import Blueprint, g, jsonify, request
from database import check_db_health, get_db
from models.booking import sanitize_booking_doc
from models.engagement import sanitize_report_doc, slugify_category
from models.service import sanitize_service_doc
from models.user import clean_text, sanitize_user_doc, utc_now_iso
from utils.auth_middleware import require_role

admin_bp = Blueprint("admin", __name__, url_prefix="/api/admin")


@admin_bp.get("/overview")
@require_role("admin")
def admin_overview():
    db = get_db()
    health = check_db_health()
    if db is None:
        return jsonify({"error": "Database unavailable.", "database": health}), 503

    customers_count = db.users.count_documents({"role": "customer"})
    merchants_count = db.users.count_documents({"role": "merchant"})
    admins_count = db.users.count_documents({"role": "admin"})
    total_services = db.services.count_documents({})
    active_services = db.services.count_documents({"is_active": True})
    total_bookings = db.bookings.count_documents({})
    open_reports = db.reports.count_documents({"status": "open"})

    recent_users = []
    for doc in db.users.find().sort("created_at", -1).limit(50):
        merchant_doc = db.merchants.find_one({"user_id": doc["_id"]}) if doc.get("role") == "merchant" else None
        recent_users.append(sanitize_user_doc(doc, merchant_doc))

    categories = []
    for cat in db.categories.find().sort("name", 1):
        categories.append(
            {
                "id": str(cat["_id"]),
                "slug": cat.get("slug", ""),
                "name": cat.get("name", ""),
                "description": cat.get("description", ""),
                "icon": cat.get("icon", "chat"),
                "is_active": bool(cat.get("is_active", True)),
                "service_count": db.services.count_documents({"category_slug": cat["slug"]}),
            }
        )

    cat_map = {c["slug"]: c for c in db.categories.find()}
    merchant_map = {str(m["_id"]): m for m in db.merchants.find()}
    services = [
        sanitize_service_doc(svc, merchant_map.get(str(svc.get("merchant_id"))), cat_map.get(svc.get("category_slug")))
        for svc in db.services.find().sort("created_at", -1).limit(50)
    ]

    bookings = [
        sanitize_booking_doc(b, include_customer_phone=False)
        for b in db.bookings.find().sort("created_at", -1).limit(30)
    ]

    svc_map = {str(s["_id"]): s for s in db.services.find()}
    reports = [
        sanitize_report_doc(r, svc_map.get(str(r.get("service_id"))))
        for r in db.reports.find().sort("created_at", -1).limit(50)
    ]

    return jsonify(
        {
            "stats": {
                "customers": customers_count,
                "merchants": merchants_count,
                "admins": admins_count,
                "total_users": customers_count + merchants_count + admins_count,
                "total_services": total_services,
                "active_services": active_services,
                "total_bookings": total_bookings,
                "total_categories": len(categories),
                "open_reports": open_reports,
            },
            "database": health,
            "users": recent_users,
            "categories": categories,
            "services": services,
            "bookings": bookings,
            "reports": reports,
        }
    ), 200


@admin_bp.patch("/merchants/<merchant_id>/healthcare-credentials")
@require_role("admin")
def review_healthcare_credentials(merchant_id: str):
    db = get_db()
    if db is None:
        return jsonify({"error": "Database unavailable."}), 503
    try:
        merchant_oid = ObjectId(merchant_id)
    except Exception:
        return jsonify({"error": "Invalid merchant identifier."}), 400

    data = request.get_json(silent=True) or {}
    verified = data.get("verified")
    if not isinstance(verified, bool):
        return jsonify({"error": "Set verified to true or false."}), 400

    credentials = []
    if verified:
        raw_credentials = data.get("professional_credentials")
        if not isinstance(raw_credentials, list) or not raw_credentials or len(raw_credentials) > 10:
            return jsonify({"error": "At least one professional credential is required for verification."}), 400
        for raw in raw_credentials:
            if not isinstance(raw, dict):
                return jsonify({"error": "Each credential must include a name and issuing body."}), 400
            name = clean_text(raw.get("name"), 120)
            issuing_body = clean_text(raw.get("issuing_body"), 160)
            if len(name) < 2 or len(issuing_body) < 2:
                return jsonify(
                    {"error": "Credential name and issuing body must each be at least 2 characters."}
                ), 400
            credentials.append({"name": name, "issuing_body": issuing_body})

    merchant = db.merchants.find_one({"_id": merchant_oid})
    if not merchant:
        return jsonify({"error": "Merchant profile not found."}), 404
    now = utc_now_iso()
    db.merchants.update_one(
        {"_id": merchant_oid},
        {
            "$set": {
                "healthcare_credentials_verified": verified,
                "professional_credentials": credentials if verified else [],
                "healthcare_credentials_verified_at": now if verified else None,
                "updated_at": now,
            }
        },
    )
    return jsonify(
        {
            "message": (
                "Healthcare credentials verified by an administrator."
                if verified
                else "Healthcare credential verification has been revoked."
            )
        }
    ), 200


@admin_bp.patch("/users/<user_id>/status")
@require_role("admin")
def toggle_user_status(user_id: str):
    db = get_db()
    if db is None:
        return jsonify({"error": "Database unavailable."}), 503

    try:
        u_oid = ObjectId(user_id)
    except Exception:
        return jsonify({"error": "Invalid user identifier."}), 400

    if str(u_oid) == g.current_user.get("sub"):
        return jsonify({"error": "You cannot deactivate your own active admin account."}), 400

    target = db.users.find_one({"_id": u_oid})
    if not target:
        return jsonify({"error": "User account not found."}), 404
    if target.get("role") == "admin":
        return jsonify({"error": "Administrator accounts cannot be deactivated here."}), 403

    data = request.get_json(silent=True) or {}
    is_active = bool(data.get("is_active", True))
    db.users.update_one({"_id": u_oid}, {"$set": {"is_active": is_active, "updated_at": utc_now_iso()}})
    updated = db.users.find_one({"_id": u_oid})
    merchant_doc = db.merchants.find_one({"user_id": u_oid}) if updated.get("role") == "merchant" else None
    return jsonify(
        {
            "message": f"Account {'activated' if is_active else 'deactivated'}.",
            "user": sanitize_user_doc(updated, merchant_doc),
        }
    ), 200


@admin_bp.post("/categories")
@require_role("admin")
def create_category():
    db = get_db()
    if db is None:
        return jsonify({"error": "Database unavailable."}), 503

    data = request.get_json(silent=True) or {}
    name = clean_text(data.get("name"), 80)
    description = clean_text(data.get("description"), 200)
    icon = clean_text(data.get("icon") or "sparkles", 30)
    if len(name) < 3:
        return jsonify({"error": "Category name must be at least 3 characters."}), 400

    slug = slugify_category(name)
    if not slug:
        return jsonify({"error": "Invalid category name."}), 400
    if db.categories.find_one({"slug": slug}):
        return jsonify({"error": "A category with this name already exists."}), 409

    now = utc_now_iso()
    cat_doc = {
        "slug": slug,
        "name": name,
        "description": description or f"{name} specialists and local service listings.",
        "icon": icon,
        "is_active": True,
        "created_at": now,
        "updated_at": now,
    }
    res = db.categories.insert_one(cat_doc)
    return jsonify(
        {
            "message": "Category created.",
            "category": {
                "id": str(res.inserted_id),
                "slug": slug,
                "name": name,
                "description": cat_doc["description"],
                "icon": icon,
                "is_active": True,
                "service_count": 0,
            },
        }
    ), 201


@admin_bp.patch("/categories/<cat_id>")
@require_role("admin")
def update_category(cat_id: str):
    db = get_db()
    if db is None:
        return jsonify({"error": "Database unavailable."}), 503

    try:
        c_oid = ObjectId(cat_id)
    except Exception:
        return jsonify({"error": "Invalid category identifier."}), 400

    existing = db.categories.find_one({"_id": c_oid})
    if not existing:
        return jsonify({"error": "Category not found."}), 404

    data = request.get_json(silent=True) or {}
    updates = {"updated_at": utc_now_iso()}
    if "is_active" in data:
        updates["is_active"] = bool(data["is_active"])
    if "name" in data and clean_text(data["name"], 80):
        updates["name"] = clean_text(data["name"], 80)
    if "description" in data:
        updates["description"] = clean_text(data["description"], 200)

    db.categories.update_one({"_id": c_oid}, {"$set": updates})
    updated = db.categories.find_one({"_id": c_oid})
    return jsonify(
        {
            "message": "Category updated.",
            "category": {
                "id": str(updated["_id"]),
                "slug": updated.get("slug", ""),
                "name": updated.get("name", ""),
                "description": updated.get("description", ""),
                "icon": updated.get("icon", "chat"),
                "is_active": bool(updated.get("is_active", True)),
            },
        }
    ), 200


@admin_bp.patch("/services/<service_id>/status")
@require_role("admin")
def toggle_service_status(service_id: str):
    db = get_db()
    if db is None:
        return jsonify({"error": "Database unavailable."}), 503

    try:
        s_oid = ObjectId(service_id)
    except Exception:
        return jsonify({"error": "Invalid service identifier."}), 400

    svc = db.services.find_one({"_id": s_oid})
    if not svc:
        return jsonify({"error": "Service listing not found."}), 404

    data = request.get_json(silent=True) or {}
    is_active = bool(data.get("is_active", True))
    db.services.update_one({"_id": s_oid}, {"$set": {"is_active": is_active, "updated_at": utc_now_iso()}})
    return jsonify({"message": f"Service {'activated' if is_active else 'deactivated'}."}), 200


@admin_bp.patch("/reports/<report_id>")
@require_role("admin")
def resolve_report(report_id: str):
    db = get_db()
    if db is None:
        return jsonify({"error": "Database unavailable."}), 503

    try:
        r_oid = ObjectId(report_id)
    except Exception:
        return jsonify({"error": "Invalid report identifier."}), 400

    rep = db.reports.find_one({"_id": r_oid})
    if not rep:
        return jsonify({"error": "Report not found."}), 404

    data = request.get_json(silent=True) or {}
    status = clean_text(data.get("status"), 30).lower()
    admin_note = clean_text(data.get("admin_note"), 300)
    deactivate_service = bool(data.get("deactivate_service", False))

    if status not in {"open", "resolved", "dismissed"}:
        return jsonify({"error": "Report status must be open, resolved, or dismissed."}), 400

    now = utc_now_iso()
    db.reports.update_one(
        {"_id": r_oid},
        {"$set": {"status": status, "admin_note": admin_note, "updated_at": now}},
    )
    if deactivate_service and rep.get("service_id"):
        db.services.update_one(
            {"_id": rep["service_id"]},
            {"$set": {"is_active": False, "updated_at": now}},
        )

    updated = db.reports.find_one({"_id": r_oid})
    svc = db.services.find_one({"_id": rep.get("service_id")}) if rep.get("service_id") else None
    return jsonify(
        {
            "message": f"Report marked as {status}.",
            "report": sanitize_report_doc(updated, svc),
        }
    ), 200
