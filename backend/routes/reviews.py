from bson import ObjectId
from flask import Blueprint, g, jsonify, request
from database import get_db
from models.engagement import create_notification, sanitize_review_doc
from models.user import clean_text, utc_now_iso
from utils.auth_middleware import require_role

reviews_bp = Blueprint("reviews", __name__, url_prefix="/api/reviews")


@reviews_bp.get("")
def list_service_reviews():
    db = get_db()
    if db is None:
        return jsonify({"error": "Database unavailable."}), 503

    service_id = clean_text(request.args.get("service_id"), 60)
    if not service_id:
        return jsonify({"error": "service_id query parameter is required."}), 400
    try:
        svc_oid = ObjectId(service_id)
    except Exception:
        return jsonify({"error": "Invalid service identifier."}), 400

    docs = list(db.reviews.find({"service_id": svc_oid}).sort("created_at", -1).limit(50))
    return jsonify({"reviews": [sanitize_review_doc(doc) for doc in docs]}), 200


@reviews_bp.get("/merchant")
@require_role("merchant")
def list_merchant_reviews():
    db = get_db()
    if db is None:
        return jsonify({"error": "Database unavailable."}), 503

    user_oid = ObjectId(g.current_user["sub"])
    merchant = db.merchants.find_one({"user_id": user_oid})
    if not merchant:
        return jsonify({"error": "Merchant profile not found."}), 404

    docs = list(db.reviews.find({"merchant_id": merchant["_id"]}).sort("created_at", -1).limit(50))
    reviews = [sanitize_review_doc(doc) for doc in docs]
    avg = round(sum(r["rating"] for r in reviews) / len(reviews), 2) if reviews else 0.0
    return jsonify({"reviews": reviews, "rating_avg": avg, "review_count": len(reviews)}), 200


@reviews_bp.post("")
@require_role("customer")
def create_review():
    db = get_db()
    if db is None:
        return jsonify({"error": "Database unavailable."}), 503

    data = request.get_json(silent=True) or {}
    booking_id = clean_text(data.get("booking_id"), 60)
    comment = clean_text(data.get("comment"), 600)
    try:
        rating = int(data.get("rating", 0))
    except (TypeError, ValueError):
        return jsonify({"error": "Rating must be a whole number from 1 to 5."}), 400

    if rating < 1 or rating > 5:
        return jsonify({"error": "Rating must be between 1 and 5."}), 400
    if len(comment) < 5:
        return jsonify({"error": "Review comment must be at least 5 characters."}), 400

    try:
        b_oid = ObjectId(booking_id)
    except Exception:
        return jsonify({"error": "Invalid booking identifier."}), 400

    customer_oid = ObjectId(g.current_user["sub"])
    booking = db.bookings.find_one({"_id": b_oid})
    if not booking:
        return jsonify({"error": "Booking not found."}), 404
    if booking.get("customer_id") != customer_oid:
        return jsonify({"error": "You can only review your own bookings."}), 403
    if booking.get("booking_status") != "completed":
        return jsonify({"error": "You can only review a completed booking."}), 400

    if db.reviews.find_one({"booking_id": b_oid}):
        return jsonify({"error": "You have already submitted a review for this booking."}), 409

    now = utc_now_iso()
    review_doc = {
        "booking_id": b_oid,
        "service_id": booking["service_id"],
        "service_title": booking.get("service_title", ""),
        "merchant_id": booking["merchant_id"],
        "customer_id": customer_oid,
        "customer_name": booking.get("customer_name", "Customer"),
        "rating": rating,
        "comment": comment,
        "created_at": now,
    }
    res = db.reviews.insert_one(review_doc)
    review_doc["_id"] = res.inserted_id

    svc_reviews = list(db.reviews.find({"service_id": booking["service_id"]}))
    review_count = len(svc_reviews)
    rating_avg = round(sum(int(r.get("rating", 5)) for r in svc_reviews) / review_count, 2) if review_count else 0.0
    db.services.update_one(
        {"_id": booking["service_id"]},
        {"$set": {"rating_avg": rating_avg, "review_count": review_count, "updated_at": now}},
    )

    merchant = db.merchants.find_one({"_id": booking["merchant_id"]})
    if merchant and merchant.get("user_id"):
        create_notification(
            db,
            merchant["user_id"],
            "New Customer Review",
            f"{booking.get('customer_name', 'A customer')} rated {booking.get('service_title', 'your service')} {rating}/5.",
            "review",
            b_oid,
        )

    return jsonify(
        {
            "message": "Review submitted successfully.",
            "review": sanitize_review_doc(review_doc),
            "rating_avg": rating_avg,
            "review_count": review_count,
        }
    ), 201
