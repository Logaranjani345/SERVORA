import base64
import os
import re
import uuid
from flask import Blueprint, jsonify, request
from utils.auth_middleware import require_role

uploads_bp = Blueprint("uploads", __name__, url_prefix="/api/uploads")

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
UPLOADS_DIR = os.path.abspath(os.path.join(BASE_DIR, "..", "..", "uploads"))
MAX_BYTES = 2 * 1024 * 1024
DATA_URL_RE = re.compile(r"^data:(image/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$")


def detect_image_ext(raw_bytes: bytes) -> str:
    if raw_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if raw_bytes.startswith(b"\xff\xd8\xff"):
        return "jpg"
    if raw_bytes.startswith(b"RIFF") and raw_bytes[8:12] == b"WEBP":
        return "webp"
    return ""


@uploads_bp.post("/image")
@require_role("merchant", "admin")
def upload_image():
    data = request.get_json(silent=True) or {}
    image_data = data.get("image_data")
    if not isinstance(image_data, str):
        return jsonify({"error": "Image data must be provided."}), 400

    match = DATA_URL_RE.match(image_data.strip())
    if not match:
        return jsonify({"error": "Only PNG, JPEG, and WebP images are supported."}), 400

    try:
        raw_bytes = base64.b64decode(match.group(2), validate=True)
    except Exception:
        return jsonify({"error": "Invalid base64 image payload."}), 400

    if len(raw_bytes) == 0 or len(raw_bytes) > MAX_BYTES:
        return jsonify({"error": "Image must be under 2 MB."}), 400

    ext = detect_image_ext(raw_bytes)
    if not ext:
        return jsonify({"error": "File contents do not match a valid PNG, JPEG, or WebP image."}), 400

    os.makedirs(UPLOADS_DIR, exist_ok=True)
    filename = f"{uuid.uuid4().hex}.{ext}"
    target_path = os.path.abspath(os.path.join(UPLOADS_DIR, filename))
    if not target_path.startswith(UPLOADS_DIR + os.sep):
        return jsonify({"error": "Invalid upload target."}), 400

    with open(target_path, "wb") as handle:
        handle.write(raw_bytes)

    return jsonify({"url": f"/uploads/{filename}"}), 201
