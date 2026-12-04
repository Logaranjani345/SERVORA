from bson import ObjectId
from flask import Blueprint, g, jsonify, request
from database import get_db
from models.booking import (
    LOCATION_ASSISTANCE_STATUSES,
    VALID_TRANSITIONS,
    generate_booking_reference,
    sanitize_booking_doc,
    validate_location_payload,
    weekday_for_iso_date,
)
from models.engagement import create_notification, sanitize_review_doc
from models.service import service_booking_error
from models.user import clean_text, utc_now_iso
from routes.payments import verify_razorpay_signature, verify_test_order
from utils.auth_middleware import require_role

bookings_bp = Blueprint("bookings", __name__, url_prefix="/api/bookings")


@bookings_bp.post("/checkout")
@require_role("customer")
def checkout_and_book():
    db = get_db()
    if db is None:
        return jsonify({"error": "Database unavailable."}), 503

    data = request.get_json(silent=True) or {}
    items = data.get("items")
    if not isinstance(items, list) or len(items) == 0 or len(items) > 10:
        return jsonify({"error": "Cart must include at least one service."}), 400

    location_data, loc_err = validate_location_payload(data.get("location"))
    if loc_err or location_data is None:
        return jsonify({"error": loc_err or "Invalid service location."}), 400

    order_id = clean_text(data.get("order_id"), 100)
    if not order_id:
        return jsonify({"error": "Payment order ID is required."}), 400

    customer_oid = ObjectId(g.current_user["sub"])
    payment_doc = db.payments.find_one({"order_id": order_id, "customer_id": customer_oid})
    if not payment_doc:
        return jsonify({"error": "Payment order record not found."}), 404
    if payment_doc.get("status") == "paid":
        return jsonify({"error": "Payment order has already been completed."}), 409

    customer_doc = db.users.find_one({"_id": customer_oid})
    if not customer_doc:
        return jsonify({"error": "Customer account not found."}), 404

    prepared_items = []
    seen_slots = set()
    subtotal = 0.0

    for item in items:
        if not isinstance(item, dict):
            return jsonify({"error": "Invalid item in cart."}), 400
        svc_id = clean_text(item.get("service_id"), 60)
        date_str = clean_text(item.get("appointment_date"), 20)
        time_slot = clean_text(item.get("appointment_time"), 20)
        instructions = clean_text(item.get("instructions") or data.get("instructions"), 400)
        try:
            qty = int(item.get("quantity", 1))
        except (TypeError, ValueError):
            return jsonify({"error": "Quantity must be an integer."}), 400
        if qty < 1 or qty > 5:
            return jsonify({"error": "Quantity must be between 1 and 5."}), 400

        weekday = weekday_for_iso_date(date_str)
        if not weekday:
            return jsonify({"error": "Invalid appointment date."}), 400

        try:
            svc_oid = ObjectId(svc_id)
        except Exception:
            return jsonify({"error": "Invalid service identifier."}), 400

        svc = db.services.find_one({"_id": svc_oid, "is_active": True})
        if not svc:
            return jsonify({"error": "Selected service is no longer active."}), 404
        eligibility_merchant = db.merchants.find_one({"_id": svc.get("merchant_id")})
        eligibility_error = service_booking_error(svc, eligibility_merchant)
        if eligibility_error:
            return jsonify({"error": eligibility_error}), 400
        if weekday not in svc.get("availability_days", []):
            return jsonify({"error": f"{svc['title']} is unavailable on {weekday}."}), 400
        if time_slot not in svc.get("time_slots", []):
            return jsonify({"error": f"Time slot {time_slot} is not offered for {svc['title']}."}), 400

        slot_key = f"{svc['merchant_id']}:{date_str}:{time_slot}"
        if slot_key in seen_slots:
            return jsonify({"error": f"Duplicate appointment slot {date_str} {time_slot} in cart."}), 409
        seen_slots.add(slot_key)

        conflict = db.appointments.find_one(
            {
                "merchant_id": svc["merchant_id"],
                "appointment_date": date_str,
                "appointment_time": time_slot,
                "status": {"$nin": ["rejected", "cancelled"]},
            }
        )
        if conflict:
            return jsonify({"error": f"Slot {date_str} {time_slot} is already reserved."}), 409

        merchant = db.merchants.find_one({"_id": svc["merchant_id"]})
        unit_price = float(svc["price"])
        line_subtotal = round(unit_price * qty, 2)
        subtotal += line_subtotal
        prepared_items.append(
            {
                "service": svc,
                "merchant": merchant,
                "quantity": qty,
                "unit_price": unit_price,
                "line_subtotal": line_subtotal,
                "appointment_date": date_str,
                "appointment_time": time_slot,
                "instructions": instructions,
            }
        )

    platform_fee = round(subtotal * 0.05, 2)
    expected_total = round(subtotal + platform_fee, 2)
    expected_cents = int(round(expected_total * 100))

    if expected_cents != int(payment_doc.get("amount_cents", 0)):
        return jsonify({"error": "Cart totals changed since payment order creation. Please retry checkout."}), 400

    # Verify payment signature on backend
    mode = payment_doc.get("mode", "test-checkout")
    if mode == "razorpay-test":
        rzp_payment_id = clean_text(data.get("razorpay_payment_id"), 100)
        rzp_signature = clean_text(data.get("razorpay_signature"), 200)
        if not verify_razorpay_signature(order_id, rzp_payment_id, rzp_signature):
            return jsonify({"error": "Razorpay payment verification failed."}), 400
        payment_status = "paid"
    else:
        order_sig = clean_text(data.get("order_signature"), 200)
        if not verify_test_order(order_id, g.current_user["sub"], expected_cents, order_sig):
            return jsonify({"error": "Test checkout verification signature is invalid."}), 400
        payment_status = "test_paid"

    now = utc_now_iso()
    db.payments.update_one(
        {"_id": payment_doc["_id"]},
        {"$set": {"status": payment_status, "verified_at": now}},
    )

    created_bookings = []
    for entry in prepared_items:
        svc = entry["service"]
        merchant = entry["merchant"]
        line_fee = round(entry["line_subtotal"] * 0.05, 2)
        line_total = round(entry["line_subtotal"] + line_fee, 2)
        ref = generate_booking_reference()
        booking_doc = {
            "booking_reference": ref,
            "order_id": order_id,
            "customer_id": customer_oid,
            "customer_name": customer_doc.get("full_name", ""),
            "customer_phone": customer_doc.get("phone", ""),
            "merchant_id": svc["merchant_id"],
            "merchant_name": merchant.get("business_name", "") if merchant else "",
            "service_id": svc["_id"],
            "service_title": svc["title"],
            "quantity": entry["quantity"],
            "unit_price": entry["unit_price"],
            "total_amount": line_total,
            "currency": "INR",
            "appointment_date": entry["appointment_date"],
            "appointment_time": entry["appointment_time"],
            "instructions": entry["instructions"],
            "location": {
                "address": location_data["address"],
                "landmark": location_data["landmark"],
                "directions": location_data["directions"],
                "coordinates": location_data["coordinates"],
            },
            "location_assistance_status": location_data["assistance_status"],
            "clarified_location": "",
            "payment_status": payment_status,
            "payment_mode": mode,
            "booking_status": "pending",
            "created_at": now,
            "updated_at": now,
        }
        b_res = db.bookings.insert_one(booking_doc)
        booking_doc["_id"] = b_res.inserted_id

        db.appointments.insert_one(
            {
                "booking_id": b_res.inserted_id,
                "merchant_id": svc["merchant_id"],
                "service_id": svc["_id"],
                "customer_id": customer_oid,
                "appointment_date": entry["appointment_date"],
                "appointment_time": entry["appointment_time"],
                "status": "pending",
                "created_at": now,
                "updated_at": now,
            }
        )
        if merchant and merchant.get("user_id"):
            call_note = " Location call requested." if location_data["assistance_status"] == "Call Requested" else ""
            create_notification(
                db,
                merchant["user_id"],
                "New Booking Request",
                f"{ref} for {svc['title']} on {entry['appointment_date']} at {entry['appointment_time']}.{call_note}",
                "booking",
                b_res.inserted_id,
            )
        created_bookings.append(sanitize_booking_doc(booking_doc, include_customer_phone=True))

    return jsonify(
        {
            "message": "Booking confirmed successfully.",
            "bookings": created_bookings,
        }
    ), 201


@bookings_bp.get("/mine")
@require_role("customer")
def list_customer_bookings():
    db = get_db()
    if db is None:
        return jsonify({"error": "Database unavailable."}), 503

    customer_oid = ObjectId(g.current_user["sub"])
    docs = list(db.bookings.find({"customer_id": customer_oid}).sort("created_at", -1))
    b_ids = [d["_id"] for d in docs]
    review_map = {str(r["booking_id"]): sanitize_review_doc(r) for r in db.reviews.find({"booking_id": {"$in": b_ids}})}
    bookings = []
    for doc in docs:
        item = sanitize_booking_doc(doc, include_customer_phone=True)
        rev = review_map.get(str(doc["_id"]))
        item["review"] = rev
        bookings.append(item)
    return jsonify({"bookings": bookings}), 200


@bookings_bp.get("/merchant")
@require_role("merchant")
def list_merchant_bookings():
    db = get_db()
    if db is None:
        return jsonify({"error": "Database unavailable."}), 503

    user_oid = ObjectId(g.current_user["sub"])
    merchant = db.merchants.find_one({"user_id": user_oid})
    if not merchant:
        return jsonify({"error": "Merchant profile not found."}), 404

    docs = list(db.bookings.find({"merchant_id": merchant["_id"]}).sort("created_at", -1))
    bookings = [sanitize_booking_doc(doc, include_customer_phone=True) for doc in docs]

    total = len(bookings)
    pending = sum(1 for b in bookings if b["booking_status"] == "pending")
    completed = sum(1 for b in bookings if b["booking_status"] == "completed")
    call_requests = sum(1 for b in bookings if b["location_assistance_status"] == "Call Requested")
    revenue = round(
        sum(
            b["total_amount"]
            for b in bookings
            if b["booking_status"] in ("confirmed", "in_progress", "completed")
            and b["currency"] == "INR"
            and not b["currency_review_required"]
        ),
        2,
    )

    return jsonify(
        {
            "bookings": bookings,
            "stats": {
                "total_bookings": total,
                "pending_bookings": pending,
                "completed_bookings": completed,
                "call_requests": call_requests,
                "revenue": revenue,
            },
        }
    ), 200


@bookings_bp.patch("/<booking_id>/status")
@require_role("merchant")
def update_booking_status(booking_id: str):
    db = get_db()
    if db is None:
        return jsonify({"error": "Database unavailable."}), 503

    try:
        b_oid = ObjectId(booking_id)
    except Exception:
        return jsonify({"error": "Invalid booking identifier."}), 400

    data = request.get_json(silent=True) or {}
    next_status = clean_text(data.get("status"), 30).lower()

    user_oid = ObjectId(g.current_user["sub"])
    merchant = db.merchants.find_one({"user_id": user_oid})
    if not merchant:
        return jsonify({"error": "Merchant profile not found."}), 404

    booking = db.bookings.find_one({"_id": b_oid})
    if not booking:
        return jsonify({"error": "Booking not found."}), 404
    if booking.get("merchant_id") != merchant["_id"]:
        return jsonify({"error": "You can only manage bookings assigned to your business."}), 403

    current_status = booking.get("booking_status", "pending")
    if next_status not in VALID_TRANSITIONS.get(current_status, set()):
        return jsonify({"error": f"Cannot transition booking from '{current_status}' to '{next_status}'."}), 400

    now = utc_now_iso()
    db.bookings.update_one(
        {"_id": b_oid},
        {"$set": {"booking_status": next_status, "updated_at": now}},
    )
    db.appointments.update_one(
        {"booking_id": b_oid},
        {"$set": {"status": next_status, "updated_at": now}},
    )
    create_notification(
        db,
        booking["customer_id"],
        "Booking Status Updated",
        f"Booking {booking.get('booking_reference', '')} ({booking.get('service_title', '')}) is now {next_status.replace('_', ' ')}.",
        "booking",
        b_oid,
    )
    updated = db.bookings.find_one({"_id": b_oid})
    return jsonify(
        {
            "message": f"Booking marked as {next_status}.",
            "booking": sanitize_booking_doc(updated, include_customer_phone=True),
        }
    ), 200


@bookings_bp.patch("/<booking_id>/location-assistance")
@require_role("merchant")
def update_location_assistance(booking_id: str):
    db = get_db()
    if db is None:
        return jsonify({"error": "Database unavailable."}), 503

    try:
        b_oid = ObjectId(booking_id)
    except Exception:
        return jsonify({"error": "Invalid booking identifier."}), 400

    data = request.get_json(silent=True) or {}
    status = clean_text(data.get("location_assistance_status"), 40)
    clarified = clean_text(data.get("clarified_location"), 260)

    if status not in LOCATION_ASSISTANCE_STATUSES:
        return jsonify({"error": "Invalid location assistance status."}), 400

    user_oid = ObjectId(g.current_user["sub"])
    merchant = db.merchants.find_one({"user_id": user_oid})
    if not merchant:
        return jsonify({"error": "Merchant profile not found."}), 404

    booking = db.bookings.find_one({"_id": b_oid})
    if not booking:
        return jsonify({"error": "Booking not found."}), 404
    if booking.get("merchant_id") != merchant["_id"]:
        return jsonify({"error": "Access denied for this booking."}), 403

    now = utc_now_iso()
    update_fields = {"location_assistance_status": status, "updated_at": now}
    if "clarified_location" in data:
        update_fields["clarified_location"] = clarified

    db.bookings.update_one({"_id": b_oid}, {"$set": update_fields})
    note_suffix = f" Note: {clarified}" if clarified else ""
    create_notification(
        db,
        booking["customer_id"],
        "Location Assistance Update",
        f"Location status for {booking.get('booking_reference', '')} updated to {status}.{note_suffix}",
        "location",
        b_oid,
    )
    updated = db.bookings.find_one({"_id": b_oid})
    return jsonify(
        {
            "message": "Location assistance updated.",
            "booking": sanitize_booking_doc(updated, include_customer_phone=True),
        }
    ), 200


@bookings_bp.post("/<booking_id>/request-call")
@require_role("customer")
def customer_request_call(booking_id: str):
    db = get_db()
    if db is None:
        return jsonify({"error": "Database unavailable."}), 503

    try:
        b_oid = ObjectId(booking_id)
    except Exception:
        return jsonify({"error": "Invalid booking identifier."}), 400

    customer_oid = ObjectId(g.current_user["sub"])
    booking = db.bookings.find_one({"_id": b_oid})
    if not booking:
        return jsonify({"error": "Booking not found."}), 404
    if booking.get("customer_id") != customer_oid:
        return jsonify({"error": "You can only request assistance for your own bookings."}), 403

    db.bookings.update_one(
        {"_id": b_oid},
        {"$set": {"location_assistance_status": "Call Requested", "updated_at": utc_now_iso()}},
    )
    merchant = db.merchants.find_one({"_id": booking.get("merchant_id")})
    if merchant and merchant.get("user_id"):
        create_notification(
            db,
            merchant["user_id"],
            "Location Call Requested",
            f"{booking.get('customer_name', 'Customer')} requested a call for {booking.get('booking_reference', '')}.",
            "location",
            b_oid,
        )
    updated = db.bookings.find_one({"_id": b_oid})
    return jsonify(
        {
            "message": "Call request sent to your assigned merchant.",
            "booking": sanitize_booking_doc(updated, include_customer_phone=True),
        }
    ), 200
