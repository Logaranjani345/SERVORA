from flask import Blueprint, jsonify
from database import get_db

categories_bp = Blueprint("categories", __name__, url_prefix="/api/categories")


@categories_bp.get("")
def list_categories():
    db = get_db()
    if db is None:
        return jsonify({"error": "Database unavailable."}), 503

    categories = []
    for cat in db.categories.find({"is_active": True}).sort("name", 1):
        count = db.services.count_documents({"category_slug": cat["slug"], "is_active": True})
        categories.append(
            {
                "id": str(cat["_id"]),
                "slug": cat.get("slug", ""),
                "name": cat.get("name", ""),
                "description": cat.get("description", ""),
                "icon": cat.get("icon", "chat"),
                "service_count": count,
            }
        )

    return jsonify({"categories": categories}), 200
