# SERVORA — Multi-Merchant Service Marketplace

**Tagline:** *Services, closer to you.*

SERVORA connects customers who need local services with independent merchants and service providers across clean discovery, live appointment scheduling, test payment verification, doorstep location assistance, reviews, notifications, and role-protected platform administration.

---

## Architecture & Stack

### Frontend
- **Pure HTML5, CSS3, and Vanilla JavaScript (ES Modules)** in `/frontend/` (zero frontend frameworks or CSS libraries).
- **Fetch API** communication with in-memory Bearer session state (`frontend/js/state.js` & `frontend/js/api.js`).
- Responsive layout across desktop, tablet, and mobile viewports.

### Backend & Database
- **Python 3 + Flask + PyMongo** (`/backend/`) connected to **MongoDB Atlas**.
- **TypeScript + Express Server Mirror** (`/server.ts`) running on port `3000` for environments requiring Node.js runtime execution (`npm run dev` / `npm start`), with automatic MongoDB Atlas connection or local preview persistence fallback.

---

## User Roles & Implemented Workflows

### 1. Customer
- Register and sign in securely with hashed passwords (`PBKDF2`/`Werkzeug`) and signed session tokens.
- Browse and filter active services by keyword, category, location/area, price range, minimum rating, availability (`weekdays` / `weekends`), and sort order.
- View a distinct, locally stored Pexels photograph for each catalog service; `shared/service-image-sources.json` maps every service to its photo and source metadata. Distinct animated SVG assets remain available through `animation_url`, with category-specific static illustrations used as image fallbacks.
- Use the **Service Finder Assistant** (`POST /api/assistant/recommend`) powered server-side by `@google/genai` (`gemini-4-hydrogen`) when `GEMINI_API_KEY` is configured (or catalog keyword matching when omitted).
- View service details, live date/time slot availability (`GET /api/appointments/slots`), merchant profiles, and verified customer reviews.
- Add services to cart, attach street address, landmarks, gate directions, optional opt-in browser geolocation coordinates, and **Request a Call from Merchant**.
- Complete checkout via Razorpay sandbox or HMAC-signed test checkout verification, track booking lifecycle updates, submit 1–5 star ratings and reviews after booking completion, bookmark **Saved Services**, submit listing reports, and manage in-app notifications.

### 2. Merchant
- Register a business profile, upload business profile photos and a separate photograph for each service (`POST /api/uploads/image`, PNG/JPEG/WebP up to 2 MB with magic-byte validation); the service photo is stored on that service record.
- Create, edit, activate/deactivate, and delete services with custom operating days, appointment time slots, and pricing.
- Manage incoming bookings (`pending` → `confirmed` → `in_progress` → `completed` or `rejected`), view assigned customer phone details and `tel:` call triggers when location assistance is requested, and save arrival notes (`clarified_location`).
- Track business statistics, customer reviews, and real-time in-app notifications.

### 3. Admin
- Access the protected Admin Portal via `ADMIN_PASSCODE` or initial admin claim (`POST /api/auth/admin-claim`).
- View platform statistics (accounts, active services, bookings, categories, open reports).
- Activate or deactivate customer and merchant accounts (`PATCH /api/admin/users/:id/status`).
- Create and toggle service categories (`POST /api/admin/categories`, `PATCH /api/admin/categories/:id`).
- Moderate service listings (`PATCH /api/admin/services/:id/status`) and resolve or dismiss customer/merchant reports (`PATCH /api/admin/reports/:id`).

---

## Environment Variables

Copy `.env.example` to `.env` (or configure Secrets in your hosting environment):

| Variable | Purpose |
| --- | --- |
| `MONGODB_URI` | MongoDB Atlas connection string |
| `MONGODB_DB_NAME` | Database name (default: `servora`) |
| `JWT_SECRET` | Signing secret for Bearer tokens and test checkout signatures |
| `ADMIN_PASSCODE` | Optional passcode for Administrator portal sign-in |
| `GEMINI_API_KEY` | Optional server-side Gemini key for Service Finder Assistant |
| `RAZORPAY_KEY_ID` | Optional Razorpay sandbox key ID |
| `RAZORPAY_KEY_SECRET` | Optional Razorpay sandbox key secret |
| `CORS_ORIGIN` | Allowed frontend origin (default: `http://localhost:3000`) |

---

## Running Locally

### Option A: Python Flask + MongoDB Atlas (`/backend/`)
```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
python app.py
```

### Option B: Node.js Full-Stack Server (Port `3000`)
```bash
npm install
npm run dev
```

### Production Build & Start
```bash
npm run build
npm start
```

---

## Core API Endpoints

- **Health & Auth**: `GET /api/health`, `GET /api/auth/status`, `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/admin-claim`, `POST /api/auth/admin-login`, `GET /api/auth/me`, `POST /api/auth/logout`, `PUT /api/users/profile`
- **Marketplace & Uploads**: `GET /api/categories`, `GET /api/merchants`, `GET /api/merchants/:id`, `PUT /api/merchants/profile-image`, `GET /api/services`, `GET /api/services/:id`, `GET /api/services/mine`, `POST /api/services`, `PUT /api/services/:id`, `DELETE /api/services/:id`, `POST /api/uploads/image`
- **Booking & Location Assistance**: `GET /api/appointments/slots`, `POST /api/payments/create-order`, `POST /api/bookings/checkout`, `GET /api/bookings/mine`, `GET /api/bookings/merchant`, `PATCH /api/bookings/:id/status`, `PATCH /api/bookings/:id/location-assistance`, `POST /api/bookings/:id/request-call`
- **Engagement & Assistant**: `GET/POST/DELETE /api/favourites`, `GET/POST /api/reviews`, `GET /api/reviews/merchant`, `GET /api/notifications`, `PATCH /api/notifications/:id/read`, `POST /api/notifications/read-all`, `POST /api/reports`, `POST /api/assistant/recommend`
- **Admin Moderation**: `GET /api/admin/overview`, `PATCH /api/admin/users/:id/status`, `POST /api/admin/categories`, `PATCH /api/admin/categories/:id`, `PATCH /api/admin/services/:id/status`, `PATCH /api/admin/reports/:id`
