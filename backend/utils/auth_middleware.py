from functools import wraps
from bson import ObjectId
from flask import g, jsonify, request

from database import get_db
from utils.security import decode_access_token

REVOKED_TOKENS = set()


def revoke_token(token: str) -> None:
    if token:
        REVOKED_TOKENS.add(token)


def require_auth(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        auth_header = request.headers.get("Authorization", "")
        if not auth_header.startswith("Bearer "):
            return jsonify({"error": "Authentication required."}), 401

        token = auth_header[7:].strip()
        if not token or token in REVOKED_TOKENS:
            return jsonify({"error": "Session expired or invalid."}), 401

        payload = decode_access_token(token)
        if not payload:
            return jsonify({"error": "Invalid or expired access token."}), 401

        sub = payload.get("sub")
        if sub and sub != "env-admin":
            db = get_db()
            if db is not None:
                try:
                    user_doc = db.users.find_one({"_id": ObjectId(sub)}, {"is_active": 1})
                except Exception:
                    return jsonify({"error": "Invalid user session."}), 401
                if user_doc and user_doc.get("is_active") is False:
                    return jsonify({"error": "This account has been deactivated."}), 403

        g.current_user = payload
        g.access_token = token
        return fn(*args, **kwargs)

    return wrapper


def require_role(*allowed_roles: str):
    def decorator(fn):
        @wraps(fn)
        @require_auth
        def wrapper(*args, **kwargs):
            role = (g.current_user or {}).get("role")
            if role not in allowed_roles:
                return jsonify({"error": "Insufficient permissions for this resource."}), 403
            return fn(*args, **kwargs)

        return wrapper

    return decorator
