import secrets
from bson import ObjectId
from flask import Blueprint, g, jsonify, request
from pymongo.errors import DuplicateKeyError

from config import Config
from database import get_db
from models.user import (
    clean_text,
    normalize_email,
    sanitize_user_doc,
    utc_now_iso,
    validate_registration_payload,
)
from utils.auth_middleware import require_auth, revoke_token
from utils.security import create_access_token, hash_password, verify_password

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")


@auth_bp.get("/status")
def auth_status():
    db = get_db()
    admin_claimed = False
    if db is not None:
        admin_claimed = db.users.count_documents({"role": "admin"}, limit=1) > 0
    return jsonify(
        {
            "admin_env_configured": bool(Config.ADMIN_PASSCODE),
            "admin_claimed": admin_claimed,
        }
    ), 200


@auth_bp.post("/register")
def register():
    db = get_db()
    if db is None:
        return jsonify({"error": "Database connection is not configured. Please set MONGODB_URI."}), 503

    payload = request.get_json(silent=True)
    cleaned, error = validate_registration_payload(payload)
    if error or cleaned is None:
        return jsonify({"error": error or "Invalid registration input."}), 400

    now = utc_now_iso()
    user_doc = {
        "full_name": cleaned["full_name"],
        "email": cleaned["email"],
        "phone": cleaned["phone"],
        "city": cleaned["city"],
        "role": cleaned["role"],
        "password_hash": hash_password(cleaned["password"]),
        "is_active": True,
        "created_at": now,
        "updated_at": now,
    }

    try:
        user_result = db.users.insert_one(user_doc)
    except DuplicateKeyError:
        return jsonify({"error": "An account with this email already exists."}), 409

    user_doc["_id"] = user_result.inserted_id
    merchant_doc = None

    if cleaned["role"] == "merchant":
        merchant_doc = {
            "user_id": user_result.inserted_id,
            "business_name": cleaned["business_name"],
            "primary_category": cleaned["primary_category"],
            "service_area": cleaned["service_area"],
            "bio": "",
            "is_verified": False,
            "created_at": now,
            "updated_at": now,
        }
        merchant_res = db.merchants.insert_one(merchant_doc)
        merchant_doc["_id"] = merchant_res.inserted_id

    token = create_access_token(str(user_doc["_id"]), user_doc["role"], user_doc["email"])
    return jsonify(
        {
            "message": "Account registered successfully.",
            "token": token,
            "user": sanitize_user_doc(user_doc, merchant_doc),
        }
    ), 201


@auth_bp.post("/login")
def login():
    db = get_db()
    if db is None:
        return jsonify({"error": "Database connection is not configured. Please set MONGODB_URI."}), 503

    data = request.get_json(silent=True) or {}
    email = normalize_email(data.get("email"))
    password = data.get("password")

    if not email or not isinstance(password, str) or not password:
        return jsonify({"error": "Email and password are required."}), 400

    user_doc = db.users.find_one({"email": email})
    if not user_doc or not verify_password(password, user_doc.get("password_hash", "")):
        return jsonify({"error": "Invalid email or password."}), 401

    if not user_doc.get("is_active", True):
        return jsonify({"error": "This account has been deactivated."}), 403

    merchant_doc = None
    if user_doc.get("role") == "merchant":
        merchant_doc = db.merchants.find_one({"user_id": user_doc["_id"]})

    token = create_access_token(str(user_doc["_id"]), user_doc["role"], user_doc["email"])
    return jsonify(
        {
            "message": "Signed in successfully.",
            "token": token,
            "user": sanitize_user_doc(user_doc, merchant_doc),
        }
    ), 200


@auth_bp.post("/admin-claim")
def admin_claim():
    db = get_db()
    if db is None:
        return jsonify({"error": "Database connection is not configured."}), 503

    if Config.ADMIN_PASSCODE:
        return jsonify({"error": "Admin passcode is already managed via environment configuration."}), 403

    if db.users.count_documents({"role": "admin"}, limit=1) > 0:
        return jsonify({"error": "Admin account has already been claimed."}), 409

    data = request.get_json(silent=True) or {}
    full_name = clean_text(data.get("full_name") or "Platform Administrator", 100)
    email = normalize_email(data.get("email"))
    password = data.get("password")

    if not email or "@" not in email:
        return jsonify({"error": "A valid administrator email is required."}), 400
    if not isinstance(password, str) or len(password) < 8:
        return jsonify({"error": "Administrator password must be at least 8 characters."}), 400

    now = utc_now_iso()
    admin_doc = {
        "full_name": full_name,
        "email": email,
        "phone": "",
        "city": "",
        "role": "admin",
        "password_hash": hash_password(password),
        "is_active": True,
        "created_at": now,
        "updated_at": now,
    }
    try:
        res = db.users.insert_one(admin_doc)
    except DuplicateKeyError:
        return jsonify({"error": "Email is already registered."}), 409

    admin_doc["_id"] = res.inserted_id
    token = create_access_token(str(admin_doc["_id"]), "admin", admin_doc["email"])
    return jsonify(
        {
            "message": "Administrator account claimed and initialized.",
            "token": token,
            "user": sanitize_user_doc(admin_doc),
        }
    ), 201


@auth_bp.post("/admin-login")
def admin_login():
    db = get_db()
    data = request.get_json(silent=True) or {}
    passcode = data.get("passcode")
    email = normalize_email(data.get("email"))
    password = data.get("password")

    # Environment passcode takes precedence when configured
    if Config.ADMIN_PASSCODE:
        if not isinstance(passcode, str) or not secrets.compare_digest(passcode, Config.ADMIN_PASSCODE):
            return jsonify({"error": "Invalid administrator passcode."}), 401
        token = create_access_token("env-admin", "admin", email or "admin@servora.local")
        return jsonify(
            {
                "message": "Administrator signed in.",
                "token": token,
                "user": {
                    "id": "env-admin",
                    "full_name": "Platform Administrator",
                    "email": email or "admin@servora.local",
                    "role": "admin",
                    "is_active": True,
                },
            }
        ), 200

    if db is None:
        return jsonify({"error": "Database connection is not configured."}), 503

    admin_doc = db.users.find_one({"role": "admin", "email": email}) if email else db.users.find_one({"role": "admin"})
    if not admin_doc or not isinstance(password, str) or not verify_password(password, admin_doc.get("password_hash", "")):
        return jsonify({"error": "Invalid administrator credentials."}), 401

    token = create_access_token(str(admin_doc["_id"]), "admin", admin_doc["email"])
    return jsonify(
        {
            "message": "Administrator signed in.",
            "token": token,
            "user": sanitize_user_doc(admin_doc),
        }
    ), 200


@auth_bp.get("/me")
@require_auth
def get_me():
    current = g.current_user
    if current.get("sub") == "env-admin" and current.get("role") == "admin":
        return jsonify(
            {
                "user": {
                    "id": "env-admin",
                    "full_name": "Platform Administrator",
                    "email": current.get("email", "admin@servora.local"),
                    "role": "admin",
                    "is_active": True,
                }
            }
        ), 200

    db = get_db()
    if db is None:
        return jsonify({"error": "Database unavailable."}), 503

    try:
        user_oid = ObjectId(current["sub"])
    except Exception:
        return jsonify({"error": "Invalid user session."}), 401

    user_doc = db.users.find_one({"_id": user_oid})
    if not user_doc:
        return jsonify({"error": "User account not found."}), 404

    merchant_doc = None
    if user_doc.get("role") == "merchant":
        merchant_doc = db.merchants.find_one({"user_id": user_doc["_id"]})

    return jsonify({"user": sanitize_user_doc(user_doc, merchant_doc)}), 200


@auth_bp.post("/logout")
@require_auth
def logout():
    revoke_token(getattr(g, "access_token", ""))
    return jsonify({"message": "Signed out successfully."}), 200
