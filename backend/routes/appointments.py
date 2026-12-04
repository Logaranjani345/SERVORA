from bson import ObjectId
from flask import Blueprint, jsonify, request
from database import get_db
from models.booking import weekday_for_iso_date
from models.user import clean_text

appointments_bp = Blueprint("appointments", __name__, url_prefix="/api/appointments")


@appointments_bp.get("/slots")
def get_available_slots():
    db = get_db()
    if db is None:
        return jsonify({"error": "Database unavailable."}), 503

    service_id = clean_text(request.args.get("service_id"), 60)
    date_str = clean_text(request.args.get("date"), 20)

    if not service_id or not date_str:
        return jsonify({"error": "service_id and date (YYYY-MM-DD) are required."}), 400

    weekday = weekday_for_iso_date(date_str)
    if not weekday:
        return jsonify({"error": "Invalid date format. Use YYYY-MM-DD."}), 400

    try:
        svc_oid = ObjectId(service_id)
    except Exception:
        return jsonify({"error": "Invalid service identifier."}), 400

    service = db.services.find_one({"_id": svc_oid, "is_active": True})
    if not service:
        return jsonify({"error": "Service not found or inactive."}), 404

    avail_days = service.get("availability_days", [])
    is_day_available = weekday in avail_days
    all_slots = service.get("time_slots", [])

    booked_cursor = db.appointments.find(
        {
            "merchant_id": service["merchant_id"],
            "appointment_date": date_str,
            "status": {"$nin": ["rejected", "cancelled"]},
        }
    )
    booked_slots = {doc.get("appointment_time") for doc in booked_cursor}
    available_slots = [s for s in all_slots if s not in booked_slots] if is_day_available else []

    return jsonify(
        {
            "date": date_str,
            "weekday": weekday,
            "is_day_available": is_day_available,
            "all_slots": all_slots,
            "booked_slots": sorted(list(booked_slots)),
            "available_slots": available_slots,
        }
    ), 200
