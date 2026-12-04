import hashlib
import hmac
import secrets
import urllib.request
import base64
import json
from bson import ObjectId
from flask import Blueprint, g, jsonify, request
from config import Config
from database import get_db
from models.booking import weekday_for_iso_date
from models.service import service_booking_error
from models.user import clean_text, utc_now_iso
from utils.auth_middleware import require_role

payments_bp = Blueprint("payments", __name__, url_prefix="/api/payments")


def sign_test_order(order_id: str, user_id: str, amount_cents: int) -> str:
    msg = f"{order_id}:{user_id}:{amount_cents}".encode("utf-8")
    return hmac.new(Config.JWT_SECRET.encode("utf-8"), msg, hashlib.sha256).hexdigest()


def verify_test_order(order_id: str, user_id: str, amount_cents: int, signature: str) -> bool:
    expected = sign_test_order(order_id, user_id, amount_cents)
    return hmac.compare_digest(expected, signature or "")


def verify_razorpay_signature(order_id: str, payment_id: str, signature: str) -> bool:
    if not Config.RAZORPAY_KEY_SECRET:
        return False
    msg = f"{order_id}|{payment_id}".encode("utf-8")
    expected = hmac.new(Config.RAZORPAY_KEY_SECRET.encode("utf-8"), msg, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature or "")


@payments_bp.post("/create-order")
@require_role("customer")
def create_payment_order():
    db = get_db()
    if db is None:
        return jsonify({"error": "Database unavailable."}), 503

    data = request.get_json(silent=True) or {}
    items = data.get("items")
    if not isinstance(items, list) or len(items) == 0 or len(items) > 10:
        return jsonify({"error": "Cart must contain between 1 and 10 service items."}), 400

    subtotal = 0.0
    for item in items:
        if not isinstance(item, dict):
            return jsonify({"error": "Invalid cart item."}), 400
        svc_id = clean_text(item.get("service_id"), 60)
        date_str = clean_text(item.get("appointment_date"), 20)
        time_slot = clean_text(item.get("appointment_time"), 20)
        try:
            qty = int(item.get("quantity", 1))
        except (TypeError, ValueError):
            return jsonify({"error": "Quantity must be an integer."}), 400
        if qty < 1 or qty > 5:
            return jsonify({"error": "Quantity must be between 1 and 5."}), 400

        weekday = weekday_for_iso_date(date_str)
        if not weekday:
            return jsonify({"error": f"Invalid appointment date for item {svc_id}."}), 400

        try:
            svc_oid = ObjectId(svc_id)
        except Exception:
            return jsonify({"error": "Invalid service ID in cart."}), 400

        svc = db.services.find_one({"_id": svc_oid, "is_active": True})
        if not svc:
            return jsonify({"error": "One of the selected services is unavailable."}), 404
        merchant = db.merchants.find_one({"_id": svc.get("merchant_id")})
        eligibility_error = service_booking_error(svc, merchant)
        if eligibility_error:
            return jsonify({"error": eligibility_error}), 400
        if weekday not in svc.get("availability_days", []):
            return jsonify({"error": f"{svc['title']} is not available on {weekday}."}), 400
        if time_slot not in svc.get("time_slots", []):
            return jsonify({"error": f"Invalid time slot {time_slot} for {svc['title']}."}), 400

        conflict = db.appointments.find_one(
            {
                "merchant_id": svc["merchant_id"],
                "appointment_date": date_str,
                "appointment_time": time_slot,
                "status": {"$nin": ["rejected", "cancelled"]},
            }
        )
        if conflict:
            return jsonify({"error": f"Slot {date_str} {time_slot} for {svc['title']} is already booked."}), 409

        subtotal += round(float(svc["price"]) * qty, 2)

    platform_fee = round(subtotal * 0.05, 2)
    total_amount = round(subtotal + platform_fee, 2)
    amount_cents = int(round(total_amount * 100))
    now = utc_now_iso()

    if Config.RAZORPAY_KEY_ID and Config.RAZORPAY_KEY_SECRET:
        try:
            auth_bytes = f"{Config.RAZORPAY_KEY_ID}:{Config.RAZORPAY_KEY_SECRET}".encode("utf-8")
            auth_header = base64.b64encode(auth_bytes).decode("ascii")
            req_body = json.dumps(
                {
                    "amount": amount_cents,
                    "currency": "INR",
                    "receipt": f"srv_{secrets.token_hex(6)}",
                }
            ).encode("utf-8")
            req = urllib.request.Request(
                "https://api.razorpay.com/v1/orders",
                data=req_body,
                headers={
                    "Authorization": f"Basic {auth_header}",
                    "Content-Type": "application/json",
                },
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=8) as resp:
                rzp_data = json.loads(resp.read().decode("utf-8"))
                order_id = rzp_data["id"]
                db.payments.insert_one(
                    {
                        "order_id": order_id,
                        "customer_id": ObjectId(g.current_user["sub"]),
                        "amount": total_amount,
                        "amount_cents": amount_cents,
                        "currency": "INR",
                        "mode": "razorpay-test",
                        "status": "created",
                        "created_at": now,
                    }
                )
                return jsonify(
                    {
                        "order_id": order_id,
                        "key_id": Config.RAZORPAY_KEY_ID,
                        "subtotal": subtotal,
                        "platform_fee": platform_fee,
                        "total_amount": total_amount,
                        "amount_cents": amount_cents,
                        "currency": "INR",
                        "mode": "razorpay-test",
                    }
                ), 201
        except Exception:
            return jsonify({"error": "Failed to initialize Razorpay sandbox order."}), 502

    order_id = f"test_ord_{secrets.token_hex(8)}"
    order_token = sign_test_order(order_id, g.current_user["sub"], amount_cents)
    db.payments.insert_one(
        {
            "order_id": order_id,
            "customer_id": ObjectId(g.current_user["sub"]),
            "amount": total_amount,
            "amount_cents": amount_cents,
            "currency": "INR",
            "mode": "test-checkout",
            "status": "created",
            "created_at": now,
        }
    )
    return jsonify(
        {
            "order_id": order_id,
            "order_signature": order_token,
            "subtotal": subtotal,
            "platform_fee": platform_fee,
            "total_amount": total_amount,
            "amount_cents": amount_cents,
            "currency": "INR",
            "mode": "test-checkout",
        }
    ), 201
