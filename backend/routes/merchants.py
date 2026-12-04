from bson import ObjectId
from flask import Blueprint, g, jsonify, request
from database import get_db
from models.service import sanitize_service_doc
from models.user import clean_text, utc_now_iso
from utils.auth_middleware import require_role

merchants_bp = Blueprint("merchants", __name__, url_prefix="/api/merchants")


def sanitize_merchant_public(m_doc, service_count: int = 0, rating_avg: float = 0.0):
    return {
        "id": str(m_doc["_id"]),
        "business_name": m_doc.get("business_name", ""),
        "primary_category": m_doc.get("primary_category", ""),
        "service_area": m_doc.get("service_area", ""),
        "bio": m_doc.get("bio", ""),
        "profile_image": m_doc.get("profile_image", ""),
        "is_verified": bool(m_doc.get("is_verified", False)),
        "service_count": service_count,
        "rating_avg": round(rating_avg, 1),
    }


@merchants_bp.get("")
def list_merchants():
    db = get_db()
    if db is None:
        return jsonify({"error": "Database unavailable."}), 503

    category = clean_text(request.args.get("category"), 80)
    city = clean_text(request.args.get("city"), 80).lower()
    query_text = clean_text(request.args.get("q"), 100).lower()

    merchants = []
    for m in db.merchants.find().sort("created_at", -1):
        if category and category != "all":
            if category.lower() not in m.get("primary_category", "").lower():
                continue
        if city and city not in m.get("service_area", "").lower():
            continue
        if query_text:
            haystack = f"{m.get('business_name', '')} {m.get('primary_category', '')} {m.get('bio', '')}".lower()
            if query_text not in haystack:
                continue

        active_services = list(
            db.services.find(
                {"merchant_id": m["_id"], "is_active": True, "price_review_required": {"$ne": True}}
            )
        )
        ratings = [float(s.get("rating_avg", 0)) for s in active_services if float(s.get("rating_avg", 0)) > 0]
        avg = sum(ratings) / len(ratings) if ratings else 0.0
        merchants.append(sanitize_merchant_public(m, len(active_services), avg))

    return jsonify({"merchants": merchants}), 200


@merchants_bp.get("/<merchant_id>")
def get_merchant_detail(merchant_id: str):
    db = get_db()
    if db is None:
        return jsonify({"error": "Database unavailable."}), 503

    try:
        m_oid = ObjectId(merchant_id)
    except Exception:
        return jsonify({"error": "Invalid merchant identifier."}), 400

    merchant_doc = db.merchants.find_one({"_id": m_oid})
    if not merchant_doc:
        return jsonify({"error": "Merchant not found."}), 404

    services = []
    cat_map = {c["slug"]: c for c in db.categories.find()}
    for svc in db.services.find(
        {"merchant_id": m_oid, "is_active": True, "price_review_required": {"$ne": True}}
    ).sort("created_at", -1):
        services.append(sanitize_service_doc(svc, merchant_doc, cat_map.get(svc.get("category_slug"))))

    ratings = [s["rating_avg"] for s in services if s["rating_avg"] > 0]
    avg = sum(ratings) / len(ratings) if ratings else 0.0
    return jsonify(
        {
            "merchant": sanitize_merchant_public(merchant_doc, len(services), avg),
            "services": services,
        }
    ), 200


@merchants_bp.put("/profile-image")
@require_role("merchant")
def update_profile_image():
    db = get_db()
    if db is None:
        return jsonify({"error": "Database unavailable."}), 503

    data = request.get_json(silent=True) or {}
    image_url = clean_text(data.get("profile_image"), 300)
    if not (image_url.startswith("/uploads/") or image_url.startswith("/src/assets/images/")):
        return jsonify({"error": "Invalid profile image path."}), 400

    user_oid = ObjectId(g.current_user["sub"])
    db.merchants.update_one(
        {"user_id": user_oid},
        {"$set": {"profile_image": image_url, "updated_at": utc_now_iso()}},
    )
    merchant_doc = db.merchants.find_one({"user_id": user_oid})
    if not merchant_doc:
        return jsonify({"error": "Merchant profile not found."}), 404

    return jsonify({"message": "Merchant profile image updated.", "profile_image": image_url}), 200
