import os
from flask import Flask, jsonify, send_from_directory
from flask_cors import CORS

from config import Config
from database import init_db
from routes.admin import admin_bp
from routes.appointments import appointments_bp
from routes.assistant import assistant_bp
from routes.auth import auth_bp
from routes.bookings import bookings_bp
from routes.categories import categories_bp
from routes.event_enquiries import event_enquiries_bp
from routes.favourites import favourites_bp
from routes.health import health_bp
from routes.merchants import merchants_bp
from routes.notifications import notifications_bp
from routes.payments import payments_bp
from routes.reports import reports_bp
from routes.reviews import reviews_bp
from routes.services import services_bp
from routes.uploads import uploads_bp
from routes.users import users_bp

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.abspath(os.path.join(BASE_DIR, ".."))
FRONTEND_DIR = os.path.join(ROOT_DIR, "frontend")
ASSETS_DIR = os.path.join(ROOT_DIR, "src", "assets")
UPLOADS_DIR = os.path.join(ROOT_DIR, "uploads")


def create_app() -> Flask:
    app = Flask(__name__, static_folder=FRONTEND_DIR, static_url_path="")
    app.config.from_object(Config)

    # Restrict CORS to configured frontend origin on API endpoints
    CORS(
        app,
        resources={r"/api/*": {"origins": [Config.CORS_ORIGIN, "http://127.0.0.1:3000", "http://localhost:5000"]}},
        supports_credentials=False,
    )

    init_db()

    app.register_blueprint(health_bp)
    app.register_blueprint(auth_bp)
    app.register_blueprint(users_bp)
    app.register_blueprint(admin_bp)
    app.register_blueprint(categories_bp)
    app.register_blueprint(event_enquiries_bp)
    app.register_blueprint(merchants_bp)
    app.register_blueprint(services_bp)
    app.register_blueprint(uploads_bp)
    app.register_blueprint(appointments_bp)
    app.register_blueprint(payments_bp)
    app.register_blueprint(bookings_bp)
    app.register_blueprint(favourites_bp)
    app.register_blueprint(reviews_bp)
    app.register_blueprint(notifications_bp)
    app.register_blueprint(reports_bp)
    app.register_blueprint(assistant_bp)

    @app.get("/src/assets/<path:filename>")
    def serve_generated_assets(filename: str):
        return send_from_directory(ASSETS_DIR, filename)

    @app.get("/uploads/<path:filename>")
    def serve_uploaded_images(filename: str):
        response = send_from_directory(UPLOADS_DIR, filename)
        response.headers["X-Content-Type-Options"] = "nosniff"
        return response

    @app.get("/")
    def index():
        return send_from_directory(FRONTEND_DIR, "index.html")

    @app.after_request
    def apply_security_headers(response):
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault("Permissions-Policy", "camera=(), microphone=()")
        return response

    @app.errorhandler(404)
    def handle_not_found(error):
        return jsonify({"error": "Requested resource was not found."}), 404

    @app.errorhandler(500)
    def handle_server_error(error):
        return jsonify({"error": "An unexpected server error occurred."}), 500

    return app


app = create_app()

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=Config.PORT, debug=Config.DEBUG)
