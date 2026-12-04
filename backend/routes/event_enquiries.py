from datetime import date

from bson import ObjectId
from flask import Blueprint, g, jsonify, request

from database import get_db
from models.engagement import create_notification
from models.user import clean_text, utc_now_iso
from utils.auth_middleware import require_role

event_enquiries_bp = Blueprint("event_enquiries", __name__, url_prefix="/api/event-enquiries")


@event_enquiries_bp.post("")
@require_role("customer")
def create_event_enquiry():
    db = get_db()
    if db is None:
        return jsonify({"error": "Database unavailable."}), 503

    data = request.get_json(silent=True) or {}
    service_id = clean_text(data.get("service_id"), 60)
    event_date = clean_text(data.get("event_date"), 10)
    event_location = clean_text(data.get("event_location"), 240)
    requirements = clean_text(data.get("requirements"), 1200)
    try:
        parsed_date = date.fromisoformat(event_date)
    except ValueError:
        return jsonify({"error": "Choose a valid future event date."}), 400
    if parsed_date < date.today():
        return jsonify({"error": "Choose a valid future event date."}), 400
    if len(event_location) < 5:
        return jsonify({"error": "Enter the event location with at least 5 characters."}), 400
    raw_guest_count = data.get("guest_count")
    if isinstance(raw_guest_count, bool) or not (
        isinstance(raw_guest_count, int)
        or isinstance(raw_guest_count, str)
        and raw_guest_count.isdigit()
    ):
        return jsonify({"error": "Expected guest count must be between 1 and 10,000."}), 400
    try:
        guest_count = int(raw_guest_count)
    except (TypeError, ValueError):
        return jsonify({"error": "Expected guest count must be between 1 and 10,000."}), 400
    if guest_count < 1 or guest_count > 10000:
        return jsonify({"error": "Expected guest count must be between 1 and 10,000."}), 400
    try:
        service_oid = ObjectId(service_id)
    except Exception:
        return jsonify({"error": "Invalid event service identifier."}), 400

    service = db.services.find_one({"_id": service_oid, "is_active": True})
    if (
        not service
        or service.get("category_slug") != "events-and-celebrations"
        or service.get("pricing_type") != "quote"
        or service.get("currency") != "INR"
        or service.get("price_review_required") is True
    ):
        return jsonify({"error": "This listing is not available for event quote enquiries."}), 400
    customer_oid = ObjectId(g.current_user["sub"])
    customer = db.users.find_one({"_id": customer_oid})
    merchant = db.merchants.find_one({"_id": service.get("merchant_id")})
    if not customer or not merchant:
        return jsonify({"error": "Customer or service provider profile not found."}), 404

    now = utc_now_iso()
    enquiry = {
        "customer_id": customer_oid,
        "customer_name": customer.get("full_name", ""),
        "merchant_id": merchant["_id"],
        "service_id": service["_id"],
        "service_title": service.get("title", ""),
        "event_date": event_date,
        "event_location": event_location,
        "guest_count": guest_count,
        "requirements": requirements,
        "starting_price": float(service["price"]),
        "currency": "INR",
        "status": "pending",
        "created_at": now,
        "updated_at": now,
    }
    inserted = db.event_enquiries.insert_one(enquiry)
    create_notification(
        db,
        merchant.get("user_id"),
        "New Event Quote Enquiry",
        f"{enquiry['service_title']}: {event_date}, {guest_count} guests, {event_location}.",
        notif_type="event-enquiry",
    )
    return jsonify(
        {
            "event_enquiry_id": str(inserted.inserted_id),
            "message": "Your quote enquiry was sent to the service provider. No payment has been taken.",
        }
    ), 201
