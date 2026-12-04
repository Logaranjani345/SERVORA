from bson import ObjectId
from flask import Blueprint, g, jsonify, request
from database import get_db
from models.service import sanitize_service_doc
from models.user import clean_text, utc_now_iso
from utils.auth_middleware import require_role

favourites_bp = Blueprint("favourites", __name__, url_prefix="/api/favourites")


def _get_customer_fav_ids(db, customer_oid: ObjectId):
    docs = list(db.favourites.find({"customer_id": customer_oid}).sort("created_at", -1))
    return [doc["service_id"] for doc in docs]


@favourites_bp.get("")
@require_role("customer")
def list_favourites():
    db = get_db()
    if db is None:
        return jsonify({"error": "Database unavailable."}), 503

    customer_oid = ObjectId(g.current_user["sub"])
    fav_service_oids = _get_customer_fav_ids(db, customer_oid)
    cat_map = {c["slug"]: c for c in db.categories.find()}
    merchant_map = {str(m["_id"]): m for m in db.merchants.find()}

    favourites = []
    service_ids = []
    for svc_oid in fav_service_oids:
        svc = db.services.find_one({"_id": svc_oid, "is_active": True})
        if not svc:
            continue
        service_ids.append(str(svc["_id"]))
        m_doc = merchant_map.get(str(svc.get("merchant_id")))
        c_doc = cat_map.get(svc.get("category_slug"))
        favourites.append(sanitize_service_doc(svc, m_doc, c_doc))

    return jsonify({"favourites": favourites, "service_ids": service_ids}), 200


@favourites_bp.post("")
@require_role("customer")
def add_favourite():
    db = get_db()
    if db is None:
        return jsonify({"error": "Database unavailable."}), 503

    data = request.get_json(silent=True) or {}
    service_id = clean_text(data.get("service_id"), 60)
    try:
        svc_oid = ObjectId(service_id)
    except Exception:
        return jsonify({"error": "Invalid service identifier."}), 400

    svc = db.services.find_one({"_id": svc_oid, "is_active": True})
    if not svc:
        return jsonify({"error": "Service not found or inactive."}), 404

    customer_oid = ObjectId(g.current_user["sub"])
    db.favourites.update_one(
        {"customer_id": customer_oid, "service_id": svc_oid},
        {"$setOnInsert": {"created_at": utc_now_iso()}},
        upsert=True,
    )
    ids = [str(x) for x in _get_customer_fav_ids(db, customer_oid)]
    return jsonify({"message": "Service saved to favourites.", "service_ids": ids}), 201


@favourites_bp.delete("/<service_id>")
@require_role("customer")
def remove_favourite(service_id: str):
    db = get_db()
    if db is None:
        return jsonify({"error": "Database unavailable."}), 503

    try:
        svc_oid = ObjectId(service_id)
    except Exception:
        return jsonify({"error": "Invalid service identifier."}), 400

    customer_oid = ObjectId(g.current_user["sub"])
    db.favourites.delete_one({"customer_id": customer_oid, "service_id": svc_oid})
    ids = [str(x) for x in _get_customer_fav_ids(db, customer_oid)]
    return jsonify({"message": "Service removed from favourites.", "service_ids": ids}), 200
