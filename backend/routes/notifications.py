from bson import ObjectId
from flask import Blueprint, g, jsonify
from database import get_db
from models.engagement import sanitize_notification_doc
from utils.auth_middleware import require_auth

notifications_bp = Blueprint("notifications", __name__, url_prefix="/api/notifications")


@notifications_bp.get("")
@require_auth
def list_notifications():
    db = get_db()
    if db is None:
        return jsonify({"error": "Database unavailable."}), 503

    user_key = g.current_user["sub"]
    query_ids = [user_key]
    try:
        query_ids.append(ObjectId(user_key))
    except Exception:
        pass

    docs = list(db.notifications.find({"user_id": {"$in": query_ids}}).sort("created_at", -1).limit(50))
    items = [sanitize_notification_doc(doc) for doc in docs]
    unread_count = sum(1 for item in items if not item["is_read"])
    return jsonify({"notifications": items, "unread_count": unread_count}), 200


@notifications_bp.patch("/<notif_id>/read")
@require_auth
def mark_notification_read(notif_id: str):
    db = get_db()
    if db is None:
        return jsonify({"error": "Database unavailable."}), 503

    try:
        n_oid = ObjectId(notif_id)
    except Exception:
        return jsonify({"error": "Invalid notification identifier."}), 400

    user_key = g.current_user["sub"]
    doc = db.notifications.find_one({"_id": n_oid})
    if not doc:
        return jsonify({"error": "Notification not found."}), 404
    if str(doc.get("user_id")) != user_key:
        return jsonify({"error": "Access denied."}), 403

    db.notifications.update_one({"_id": n_oid}, {"$set": {"is_read": True}})
    updated = db.notifications.find_one({"_id": n_oid})
    return jsonify({"notification": sanitize_notification_doc(updated)}), 200


@notifications_bp.post("/read-all")
@require_auth
def mark_all_notifications_read():
    db = get_db()
    if db is None:
        return jsonify({"error": "Database unavailable."}), 503

    user_key = g.current_user["sub"]
    query_ids = [user_key]
    try:
        query_ids.append(ObjectId(user_key))
    except Exception:
        pass

    db.notifications.update_many({"user_id": {"$in": query_ids}, "is_read": False}, {"$set": {"is_read": True}})
    return jsonify({"message": "All notifications marked as read."}), 200
