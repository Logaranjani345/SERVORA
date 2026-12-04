from bson import ObjectId
from flask import Blueprint, g, jsonify, request

from database import get_db
from models.user import PHONE_RE, clean_text, sanitize_user_doc, utc_now_iso
from utils.auth_middleware import require_auth

users_bp = Blueprint("users", __name__, url_prefix="/api/users")


@users_bp.put("/profile")
@require_auth
def update_profile():
    current = g.current_user
    if current.get("sub") == "env-admin":
        return jsonify({"error": "Environment-managed admin profile cannot be modified here."}), 400

    db = get_db()
    if db is None:
        return jsonify({"error": "Database unavailable."}), 503

    try:
        user_oid = ObjectId(current["sub"])
    except Exception:
        return jsonify({"error": "Invalid user identifier."}), 401

    data = request.get_json(silent=True) or {}
    full_name = clean_text(data.get("full_name"), 100)
    phone = clean_text(data.get("phone"), 25)
    city = clean_text(data.get("city"), 80)

    if len(full_name) < 2:
        return jsonify({"error": "Full name must be at least 2 characters."}), 400
    if phone and not PHONE_RE.match(phone):
        return jsonify({"error": "Please provide a valid phone number."}), 400

    now = utc_now_iso()
    db.users.update_one(
        {"_id": user_oid},
        {"$set": {"full_name": full_name, "phone": phone, "city": city, "updated_at": now}},
    )

    user_doc = db.users.find_one({"_id": user_oid})
    if not user_doc:
        return jsonify({"error": "User not found."}), 404

    merchant_doc = None
    if user_doc.get("role") == "merchant":
        business_name = clean_text(data.get("business_name"), 120)
        primary_category = clean_text(data.get("primary_category"), 80)
        service_area = clean_text(data.get("service_area"), 100)
        bio = clean_text(data.get("bio"), 500)
        update_fields = {"updated_at": now}
        if business_name:
            update_fields["business_name"] = business_name
        if primary_category:
            update_fields["primary_category"] = primary_category
        if service_area:
            update_fields["service_area"] = service_area
        if "bio" in data:
            update_fields["bio"] = bio

        db.merchants.update_one({"user_id": user_oid}, {"$set": update_fields})
        merchant_doc = db.merchants.find_one({"user_id": user_oid})

    return jsonify(
        {
            "message": "Profile updated successfully.",
            "user": sanitize_user_doc(user_doc, merchant_doc),
        }
    ), 200
