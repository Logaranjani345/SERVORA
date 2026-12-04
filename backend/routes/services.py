from bson import ObjectId
from flask import Blueprint, g, jsonify, request
from database import get_db
from models.service import sanitize_service_doc, validate_service_payload
from models.user import clean_text, utc_now_iso
from utils.auth_middleware import require_role

services_bp = Blueprint("services", __name__, url_prefix="/api/services")


@services_bp.get("")
def list_services():
    db = get_db()
    if db is None:
        return jsonify({"error": "Database unavailable."}), 503

    q = clean_text(request.args.get("q"), 100).lower()
    category = clean_text(request.args.get("category"), 80).lower()
    location = clean_text(request.args.get("location"), 80).lower()
    availability = clean_text(request.args.get("availability"), 40).lower()
    merchant_id = clean_text(request.args.get("merchant_id"), 60)
    sort_by = clean_text(request.args.get("sort"), 30).lower()

    try:
        min_price = float(request.args.get("min_price")) if request.args.get("min_price") else None
        max_price = float(request.args.get("max_price")) if request.args.get("max_price") else None
        min_rating = float(request.args.get("min_rating")) if request.args.get("min_rating") else None
    except ValueError:
        return jsonify({"error": "Invalid numeric filter parameter."}), 400

    cat_map = {c["slug"]: c for c in db.categories.find()}
    merchant_map = {str(m["_id"]): m for m in db.merchants.find()}

    query: dict = {"is_active": True, "price_review_required": {"$ne": True}}
    if category and category != "all":
        query["category_slug"] = category
    if merchant_id:
        try:
            query["merchant_id"] = ObjectId(merchant_id)
        except Exception:
            return jsonify({"services": []}), 200

    results = []
    for svc in db.services.find(query):
        m_doc = merchant_map.get(str(svc.get("merchant_id")))
        c_doc = cat_map.get(svc.get("category_slug"))
        price = float(svc.get("price", 0))
        rating = float(svc.get("rating_avg", 0))
        area = svc.get("service_area", "")
        days = svc.get("availability_days", [])

        if min_price is not None and price < min_price:
            continue
        if max_price is not None and price > max_price:
            continue
        if min_rating is not None and rating < min_rating:
            continue
        if location and location not in area.lower():
            continue
        if availability == "weekends" and not any(d in days for d in ("Sat", "Sun")):
            continue
        if availability == "weekdays" and not any(d in days for d in ("Mon", "Tue", "Wed", "Thu", "Fri")):
            continue
        if q:
            haystack = " ".join(
                [
                    svc.get("title", ""),
                    svc.get("short_description", ""),
                    svc.get("description", ""),
                    c_doc.get("name", "") if c_doc else "",
                    m_doc.get("business_name", "") if m_doc else "",
                ]
            ).lower()
            if q not in haystack:
                continue

        results.append(sanitize_service_doc(svc, m_doc, c_doc))

    if sort_by == "price_asc":
        results.sort(key=lambda item: item["price"])
    elif sort_by == "price_desc":
        results.sort(key=lambda item: item["price"], reverse=True)
    elif sort_by == "rating_desc":
        results.sort(key=lambda item: item["rating_avg"], reverse=True)
    else:
        results.sort(key=lambda item: item["created_at"], reverse=True)

    return jsonify({"services": results}), 200


@services_bp.get("/mine")
@require_role("merchant")
def list_my_services():
    db = get_db()
    if db is None:
        return jsonify({"error": "Database unavailable."}), 503

    user_oid = ObjectId(g.current_user["sub"])
    merchant_doc = db.merchants.find_one({"user_id": user_oid})
    if not merchant_doc:
        return jsonify({"error": "Merchant profile not found."}), 404

    cat_map = {c["slug"]: c for c in db.categories.find()}
    services = [
        sanitize_service_doc(svc, merchant_doc, cat_map.get(svc.get("category_slug")))
        for svc in db.services.find({"merchant_id": merchant_doc["_id"]}).sort("created_at", -1)
    ]
    return jsonify({"services": services}), 200


@services_bp.get("/<service_id>")
def get_service_detail(service_id: str):
    db = get_db()
    if db is None:
        return jsonify({"error": "Database unavailable."}), 503

    try:
        svc_oid = ObjectId(service_id)
    except Exception:
        return jsonify({"error": "Invalid service identifier."}), 400

    svc = db.services.find_one({"_id": svc_oid})
    if not svc or svc.get("price_review_required") is True:
        return jsonify({"error": "Service not found."}), 404

    merchant_doc = db.merchants.find_one({"_id": svc.get("merchant_id")})
    category_doc = db.categories.find_one({"slug": svc.get("category_slug")})
    from models.engagement import sanitize_review_doc
    reviews = [
        sanitize_review_doc(r)
        for r in db.reviews.find({"service_id": svc_oid}).sort("created_at", -1).limit(20)
    ]
    return jsonify(
        {
            "service": sanitize_service_doc(svc, merchant_doc, category_doc),
            "reviews": reviews,
        }
    ), 200


@services_bp.post("")
@require_role("merchant")
def create_service():
    db = get_db()
    if db is None:
        return jsonify({"error": "Database unavailable."}), 503

    user_oid = ObjectId(g.current_user["sub"])
    merchant_doc = db.merchants.find_one({"user_id": user_oid})
    if not merchant_doc:
        return jsonify({"error": "Merchant profile not found."}), 404

    data = request.get_json(silent=True)
    cleaned, error = validate_service_payload(data, partial=False)
    if error or cleaned is None:
        return jsonify({"error": error or "Invalid service input."}), 400

    category_doc = db.categories.find_one({"slug": cleaned["category_slug"], "is_active": True})
    if not category_doc:
        return jsonify({"error": "Selected category does not exist."}), 400

    now = utc_now_iso()
    service_doc = {
        **cleaned,
        "merchant_id": merchant_doc["_id"],
        "category_name": category_doc["name"],
        "rating_avg": 0.0,
        "review_count": 0,
        "created_at": now,
        "updated_at": now,
    }
    res = db.services.insert_one(service_doc)
    service_doc["_id"] = res.inserted_id
    return jsonify(
        {
            "message": "Service published successfully.",
            "service": sanitize_service_doc(service_doc, merchant_doc, category_doc),
        }
    ), 201


@services_bp.put("/<service_id>")
@require_role("merchant")
def update_service(service_id: str):
    db = get_db()
    if db is None:
        return jsonify({"error": "Database unavailable."}), 503

    try:
        svc_oid = ObjectId(service_id)
    except Exception:
        return jsonify({"error": "Invalid service identifier."}), 400

    user_oid = ObjectId(g.current_user["sub"])
    merchant_doc = db.merchants.find_one({"user_id": user_oid})
    if not merchant_doc:
        return jsonify({"error": "Merchant profile not found."}), 404

    existing = db.services.find_one({"_id": svc_oid})
    if not existing:
        return jsonify({"error": "Service not found."}), 404
    if existing.get("merchant_id") != merchant_doc["_id"]:
        return jsonify({"error": "You can only update your own services."}), 403

    data = request.get_json(silent=True)
    cleaned, error = validate_service_payload(data, partial=True)
    if error or cleaned is None:
        return jsonify({"error": error or "Invalid service update."}), 400
    if existing.get("price_review_required") is True and "price" not in cleaned:
        return jsonify({"error": "Confirm this legacy service price in INR before making it active."}), 400

    next_category = cleaned.get("category_slug", existing.get("category_slug", ""))
    next_pricing = cleaned.get("pricing_type", existing.get("pricing_type", "fixed"))
    if (next_category == "events-and-celebrations") != (next_pricing == "quote"):
        return jsonify(
            {"error": "Event services must use quote pricing; other categories must use fixed pricing."}
        ), 400

    if "category_slug" in cleaned:
        category_doc = db.categories.find_one({"slug": cleaned["category_slug"], "is_active": True})
        if not category_doc:
            return jsonify({"error": "Selected category does not exist."}), 400
        cleaned["category_name"] = category_doc["name"]

    db.services.update_one({"_id": svc_oid}, {"$set": cleaned})
    updated = db.services.find_one({"_id": svc_oid})
    cat_doc = db.categories.find_one({"slug": updated.get("category_slug")})
    return jsonify(
        {
            "message": "Service updated successfully.",
            "service": sanitize_service_doc(updated, merchant_doc, cat_doc),
        }
    ), 200


@services_bp.delete("/<service_id>")
@require_role("merchant")
def delete_service(service_id: str):
    db = get_db()
    if db is None:
        return jsonify({"error": "Database unavailable."}), 503

    try:
        svc_oid = ObjectId(service_id)
    except Exception:
        return jsonify({"error": "Invalid service identifier."}), 400

    user_oid = ObjectId(g.current_user["sub"])
    merchant_doc = db.merchants.find_one({"user_id": user_oid})
    if not merchant_doc:
        return jsonify({"error": "Merchant profile not found."}), 404

    existing = db.services.find_one({"_id": svc_oid})
    if not existing:
        return jsonify({"error": "Service not found."}), 404
    if existing.get("merchant_id") != merchant_doc["_id"]:
        return jsonify({"error": "You can only delete your own services."}), 403

    db.services.delete_one({"_id": svc_oid})
    return jsonify({"message": "Service deleted successfully."}), 200
