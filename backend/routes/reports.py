from bson import ObjectId
from flask import Blueprint, g, jsonify, request
from database import get_db
from models.engagement import sanitize_report_doc
from models.user import clean_text, utc_now_iso
from utils.auth_middleware import require_role

reports_bp = Blueprint("reports", __name__, url_prefix="/api/reports")


@reports_bp.post("")
@require_role("customer", "merchant")
def submit_report():
    db = get_db()
    if db is None:
        return jsonify({"error": "Database unavailable."}), 503

    data = request.get_json(silent=True) or {}
    service_id = clean_text(data.get("service_id"), 60)
    reason = clean_text(data.get("reason"), 400)
    if len(reason) < 5:
        return jsonify({"error": "Please provide a clear reason (at least 5 characters)."}), 400

    try:
        svc_oid = ObjectId(service_id)
    except Exception:
        return jsonify({"error": "Invalid service identifier."}), 400

    svc = db.services.find_one({"_id": svc_oid})
    if not svc:
        return jsonify({"error": "Service listing not found."}), 404

    reporter_oid = ObjectId(g.current_user["sub"])
    reporter = db.users.find_one({"_id": reporter_oid})
    now = utc_now_iso()
    report_doc = {
        "service_id": svc_oid,
        "service_title": svc.get("title", ""),
        "reporter_id": reporter_oid,
        "reporter_name": reporter.get("full_name", "User") if reporter else "User",
        "reason": reason,
        "status": "open",
        "admin_note": "",
        "created_at": now,
        "updated_at": now,
    }
    res = db.reports.insert_one(report_doc)
    report_doc["_id"] = res.inserted_id
    return jsonify(
        {
            "message": "Listing report submitted for administrator review.",
            "report": sanitize_report_doc(report_doc, svc),
        }
    ), 201
