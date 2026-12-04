import json
import urllib.error
import urllib.request
from flask import Blueprint, jsonify, request
from config import Config
from database import get_db
from models.service import sanitize_service_doc
from models.user import clean_text

assistant_bp = Blueprint("assistant", __name__, url_prefix="/api/assistant")


def _catalog_keyword_match(services, prompt_text: str):
    tokens = [t for t in prompt_text.lower().split() if len(t) >= 3]
    scored = []
    for svc in services:
        hay = " ".join(
            [
                svc["title"],
                svc["category_name"],
                svc["short_description"],
                svc["description"],
                svc["service_area"],
            ]
        ).lower()
        score = sum(1 for tok in tokens if tok in hay)
        if score > 0:
            scored.append((score, svc))
    scored.sort(key=lambda pair: (pair[0], pair[1].get("rating_avg", 0)), reverse=True)
    matched = [pair[1] for pair in scored[:3]]
    if not matched:
        matched = sorted(services, key=lambda s: s.get("rating_avg", 0), reverse=True)[:3]
    return matched


@assistant_bp.post("/recommend")
def recommend_services():
    db = get_db()
    if db is None:
        return jsonify({"error": "Database unavailable."}), 503

    data = request.get_json(silent=True) or {}
    prompt = clean_text(data.get("prompt"), 400)
    if len(prompt) < 3:
        return jsonify({"error": "Please enter at least 3 characters describing the service you need."}), 400

    cat_map = {c["slug"]: c for c in db.categories.find()}
    merchant_map = {str(m["_id"]): m for m in db.merchants.find()}
    active_services = [
        sanitize_service_doc(svc, merchant_map.get(str(svc.get("merchant_id"))), cat_map.get(svc.get("category_slug")))
        for svc in db.services.find({"is_active": True, "price_review_required": {"$ne": True}}).limit(40)
    ]

    if not Config.GEMINI_API_KEY:
        matched = _catalog_keyword_match(active_services, prompt)
        reply = (
            f"Found {len(matched)} matching active service(s) in our catalog for your request."
            if matched
            else "No active services are currently listed."
        )
        return jsonify(
            {
                "mode": "catalog-match",
                "gemini_configured": False,
                "notice": "Running in catalog keyword matching mode because GEMINI_API_KEY is not configured.",
                "reply": reply,
                "recommended_services": matched,
            }
        ), 200

    catalog_summary = [
        {
            "id": s["id"],
            "title": s["title"],
            "category": s["category_name"],
            "price": s["price"],
            "area": s["service_area"],
            "summary": s["short_description"],
        }
        for s in active_services
    ]

    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent?key={Config.GEMINI_API_KEY}"
    body = {
        "systemInstruction": {
            "parts": [
                {
                    "text": (
                        "You are the SERVORA Service Finder Assistant. Recommend up to 3 active services from the "
                        "provided catalog JSON that best match the user's need. Return strictly JSON with keys "
                        "'reply' (concise 1-2 sentence helpful recommendation) and 'service_ids' (array of matching id strings)."
                    )
                }
            ]
        },
        "contents": [
            {
                "role": "user",
                "parts": [
                    {
                        "text": f"User request: {prompt}\n\nAvailable catalog:\n{json.dumps(catalog_summary)}"
                    }
                ],
            }
        ],
        "generationConfig": {"responseMimeType": "application/json"},
    }

    req = urllib.request.Request(
        url,
        data=json.dumps(body).encode("utf-8"),
        headers={"Content-Type": "application/json", "User-Agent": "aistudio-build"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
        text_out = payload["candidates"][0]["content"]["parts"][0]["text"]
        parsed = json.loads(text_out)
        rec_ids = set(parsed.get("service_ids") or [])
        recommended = [s for s in active_services if s["id"] in rec_ids][:3]
        if not recommended:
            recommended = _catalog_keyword_match(active_services, prompt)
        return jsonify(
            {
                "mode": "gemini",
                "gemini_configured": True,
                "reply": clean_text(parsed.get("reply"), 500) or "Here are the best matching services for your request.",
                "recommended_services": recommended,
            }
        ), 200
    except urllib.error.HTTPError as err:
        return jsonify({"error": f"Gemini assistant request failed ({err.code}). Please verify GEMINI_API_KEY."}), 502
    except Exception:
        return jsonify({"error": "Gemini assistant request failed. Please try again later."}), 502
