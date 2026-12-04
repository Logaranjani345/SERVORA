import os
import secrets
from dotenv import load_dotenv

load_dotenv()


class Config:
    """Application configuration loaded from environment variables."""

    ENV = os.environ.get("FLASK_ENV", "development")
    DEBUG = ENV == "development"
    PORT = int(os.environ.get("PORT", "5000"))

    # MongoDB Atlas connection string
    MONGODB_URI = os.environ.get("MONGODB_URI", "").strip()
    MONGODB_DB_NAME = os.environ.get("MONGODB_DB_NAME", "servora").strip() or "servora"

    # Signing secret for Bearer tokens (never hardcoded)
    JWT_SECRET = os.environ.get("JWT_SECRET", "").strip() or secrets.token_hex(32)
    JWT_EXPIRY_HOURS = int(os.environ.get("JWT_EXPIRY_HOURS", "24"))

    # Optional administrator passcode from environment
    ADMIN_PASSCODE = os.environ.get("ADMIN_PASSCODE", "").strip()

    # Optional Razorpay sandbox credentials
    RAZORPAY_KEY_ID = os.environ.get("RAZORPAY_KEY_ID", "").strip()
    RAZORPAY_KEY_SECRET = os.environ.get("RAZORPAY_KEY_SECRET", "").strip()

    # Optional Gemini API key for server-side assistant recommendations
    GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "").strip()

    # Explicit CORS allowlist (never wildcard on authenticated routes)
    CORS_ORIGIN = os.environ.get("CORS_ORIGIN", "http://localhost:3000").strip()
