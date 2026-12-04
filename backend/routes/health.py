from flask import Blueprint, jsonify
from database import check_db_health

health_bp = Blueprint("health", __name__, url_prefix="/api")


@health_bp.get("/health")
def health_check():
    db_status = check_db_health()
    status_code = 200 if db_status["connected"] else 503
    safe_db = {
        "connected": db_status["connected"],
        "mode": db_status.get("mode", "unknown"),
        "database": db_status.get("database", ""),
        "detail": "Connected to MongoDB Atlas." if db_status["connected"] else "Database connection unavailable.",
    }
    return jsonify(
        {
            "service": "SERVORA API",
            "phase": 5,
            "database": safe_db,
        }
    ), status_code
