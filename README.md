# 🍔 QuickBite — Smart College Canteen Management Platform

> **Smart Ordering. Less Waiting. Better Dining.**

QuickBite is an AI-powered, full-stack college canteen ordering and business intelligence platform. It provides a complete digital dining ecosystem — from customer menu browsing and secure payments to real-time kitchen operations, demand forecasting, and profitability analytics.

---

## 🏗️ Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│                     CUSTOMER PORTAL                         │
│  React + Vite + Tailwind CSS + Socket.IO Client             │
│  Menu Discovery · Cart · Checkout · Order Tracking · QR     │
├─────────────────────────────────────────────────────────────┤
│                      OWNER PORTAL                           │
│  Live Orders · KDS · Intelligent Queue · Menu Management    │
│  Inventory · AI Planner · Forecasting · Profitability       │
│  Food Waste · Payments · Sales Reports · Audit Trail        │
│  Canteen Settings                                           │
├─────────────┬─────────────────────┬─────────────────────────┤
│  Frontend   │    Backend API      │    ML Service            │
│  Port 5173  │    Port 5000        │    Port 8000             │
│  React/Vite │  Express + MongoDB  │  FastAPI + Python        │
│             │  Socket.IO + JWT    │  Ridge/RF Regression     │
│             │  Razorpay Gateway   │  Demand Forecasting      │
└─────────────┴─────────────────────┴─────────────────────────┘
```

## 📦 Technology Stack

| Layer | Technology |
|-------|-----------|
| **Frontend** | React 18, TypeScript, Vite 6, Tailwind CSS 3, Recharts, Socket.IO Client, QRCode.React |
| **Backend** | Node.js, Express 4, TypeScript, Mongoose 8 (MongoDB), Socket.IO, JWT (access + refresh tokens), Zod validation, Helmet, CORS, Rate Limiting |
| **ML Service** | Python, FastAPI, Uvicorn, scikit-learn (RandomForestRegressor), NumPy Ridge Regression fallback |
| **Payments** | Razorpay Node.js SDK (server-side order creation, HMAC webhook verification), dev simulator for testing |
| **Database** | MongoDB (or MongoDB Memory Server for local development) |
| **Deployment** | Docker, Netlify (frontend), Render (backend + ML), Docker Compose |

---

## 🚀 Quick Start (Local Development)

### Prerequisites

- **Node.js** ≥ 18
- **Python** ≥ 3.9
- **npm** (comes with Node.js)

> No external MongoDB required! The backend uses an in-memory MongoDB instance for local development (`USE_MEMORY_DB=true`).

### 1. Clone & Install Dependencies

```bash
# Install backend dependencies
cd backend
npm install

# Install frontend dependencies
cd ../frontend
npm install

# Install ML service dependencies
cd ../ml-service
pip install -r requirements.txt
```

### 2. Start All Services

**Terminal 1 — ML Service (port 8000):**
```bash
cd ml-service
python -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

**Terminal 2 — Backend API (port 5000):**
```bash
cd backend
npx tsx src/server.ts
```

> On first run, the MongoDB Memory Server downloads a ~600MB MongoDB binary. Subsequent starts are instant.

**Terminal 3 — Frontend Dev Server (port 5173):**
```bash
cd frontend
npx vite --host
```

### 3. Open in Browser

| Portal | URL | Credentials |
|--------|-----|-------------|
| **Customer Portal** | http://localhost:5173 | Register a new account, or use seeded demo accounts |
| **Owner Portal** | http://localhost:5173/owner | Email: `owner@quickbite.com` / Password: `QuickBiteAdmin2026!` |

### Demo Customer Accounts (Auto-Seeded)

| Name | Email | Password | Student ID |
|------|-------|----------|------------|
| Rohit Sharma | rohit@campus.edu | Student123! | CS2023-042 |
| Priya Patel | priya@campus.edu | Student123! | EC2024-118 |

---

## 🔑 Environment Variables

### Backend (`backend/.env`)

```env
NODE_ENV=development
PORT=5000
MONGODB_URI=                                    # Leave empty when USE_MEMORY_DB=true
USE_MEMORY_DB=true                              # Uses in-memory MongoDB for local dev
JWT_ACCESS_SECRET=your_32_char_secret_minimum
JWT_REFRESH_SECRET=your_32_char_secret_minimum
JWT_ACCESS_EXPIRY=7d
CORS_ORIGIN=http://localhost:5173
ML_SERVICE_URL=http://localhost:8000
RAZORPAY_KEY_ID=rzp_test_xxx                    # Optional for local dev
RAZORPAY_KEY_SECRET=rzp_test_secret_xxx         # Optional for local dev
RAZORPAY_WEBHOOK_SECRET=                        # For production webhook verification
ENABLE_DEV_PAYMENT_SIMULATOR=true               # Test payments without Razorpay (dev only)
ALLOW_COUNTER_ONLY_PAYMENTS=false               # For production without Razorpay
OWNER_INIT_EMAIL=owner@quickbite.com
OWNER_INIT_PASSWORD=QuickBiteAdmin2026!
OWNER_INIT_NAME=Campus Canteen Director
CAMPUS_TIMEZONE=Asia/Kolkata
```

### Frontend (`frontend/.env`)

```env
VITE_API_URL=http://localhost:5000/api/v1
VITE_SOCKET_URL=http://localhost:5000
VITE_RAZORPAY_KEY_ID=rzp_test_xxx
VITE_APP_NAME=QuickBite Canteen
VITE_ENABLE_DEV_PAYMENT_SIMULATOR=true
```

---

## 🎯 Feature Map

### Customer Portal

| Feature | Status | Description |
|---------|--------|-------------|
| ✅ Menu Discovery | Complete | Browse menu with dietary filters (Veg/Non-Veg/Vegan), category tabs, search, favorites |
| ✅ Item Details | Complete | Modal with description, allergens, prep time, reviews, today's specials |
| ✅ Smart Cart | Complete | Persistent cart with customization notes, quantity controls, tax calculation |
| ✅ Checkout | Complete | ASAP/Scheduled pickup slots, Razorpay / Simulator / Pay-at-Counter |
| ✅ Order Tracking | Complete | Real-time Socket.IO status updates, QR code for pickup verification |
| ✅ Order History | Complete | View past orders with reorder capability |
| ✅ Reviews & Ratings | Complete | Per-item star ratings and comments post-completion |
| ✅ Canteen Status | Complete | Live open/closed banner synced via Socket.IO |

### Owner Portal (15 Integrated Modules)

| Module | Route | Description |
|--------|-------|-------------|
| ✅ Executive Dashboard | `/owner/dashboard` | Revenue KPIs, order volume charts, quick navigation |
| ✅ Live Orders Center | `/owner/orders` | Real-time order management, status transitions, QR pickup verification |
| ✅ Kitchen Display (KDS) | `/owner/kds` | Touch-optimized ticket view, batch prep view, pickup handover view |
| ✅ Intelligent Queue | `/owner/queue` | Multi-factor priority scoring, starvation prevention, wait-time tracking |
| ✅ Menu Management | `/owner/menu` | CRUD operations, pricing, sold-out toggles, specials, live sync to customers |
| ✅ Inventory & Recipes | `/owner/inventory` | Stock levels, reorder alerts, ingredient-to-menu recipe mapping, restock |
| ✅ AI Prep Planner | `/owner/planner` | ML-driven preparation quantity recommendations based on demand forecasting |
| ✅ Demand Forecasting | `/owner/forecasting` | scikit-learn regression with MAE/RMSE/MAPE validation metrics |
| ✅ Profit Intelligence | `/owner/profitability` | Unit economics, gross contribution analysis, low-margin warnings |
| ✅ Food Waste Analytics | `/owner/waste` | Waste incident logging, cost tracking, feeds back into forecasting |
| ✅ Payment Ledger | `/owner/payments` | Full transaction history, gateway reconciliation, refund initiation |
| ✅ Sales Reports | `/owner/sales-reports` | Date-range revenue charts, CSV export, daily trend breakdown |
| ✅ Audit Trail | `/owner/audit-logs` | Immutable security log for all mutations (auth, pricing, payments, overrides) |
| ✅ Canteen Settings | `/owner/settings` | Open/close control, operating schedule, kitchen capacity, closure messages |

---

## 🤖 ML Service Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/health` | GET | Health check with model status |
| `/forecast` | POST | Demand predictions using 3-tier data sufficiency (INSUFFICIENT_DATA / BASELINE_HEURISTIC / TRAINED_MODEL) |
| `/recommendations` | POST | Personalized food recommendations (cold-start + history-based) |
| `/queue/predict` | POST | Kitchen queue ETA prediction |

### ML Honesty Policy

- **Tier 1 (< 10 observations):** Reports "INSUFFICIENT_DATA" — returns simple average
- **Tier 2 (10-49 observations):** Uses baseline moving average heuristic
- **Tier 3 (≥ 50 observations):** Trains RandomForestRegressor with chronological holdout validation
- No fabricated confidence scores or fake 99% accuracy claims

---

## 🔐 Security Architecture

- **JWT dual-token system:** Short-lived access tokens + long-lived refresh tokens with rotation
- **HMAC webhook verification:** Razorpay webhook payloads verified with `crypto.createHmac`
- **Production config validation:** Startup refuses to serve with weak secrets, wildcard CORS, demo credentials, or enabled simulator
- **Rate limiting:** 500 req/15min general API limit
- **Helmet security headers:** XSS, clickjacking, MIME-type sniffing protection
- **Audit trail:** Immutable log of all sensitive operations (logins, price changes, refunds, overrides)
- **Dev simulator gating:** Payment simulator strictly disabled in production (`ENABLE_DEV_PAYMENT_SIMULATOR` ignored when `NODE_ENV=production`)

---

## 🗄️ Database Models

| Model | Purpose |
|-------|---------|
| `User` | Customers and owners with roles, dietary preferences, favorites |
| `Category` | Menu categories with meal periods and sort order |
| `MenuItem` | Food items with pricing, variable cost, dietary tags, allergens |
| `Order` | Complete order lifecycle with payment tracking and queue position |
| `Payment` | Gateway transaction records with reconciliation status |
| `Inventory` | Raw material stock levels with reorder thresholds |
| `InventoryMovement` | Stock change audit trail (restocks, deductions, adjustments) |
| `Recipe` | Ingredient-to-menu-item mappings for auto stock deduction |
| `PickupSlot` | Time-slot capacity management for scheduled pickups |
| `Review` | Per-item customer ratings and comments |
| `WasteRecord` | Food waste incidents for forecasting feedback |
| `CanteenSettings` | Singleton operating configuration (open/close, hours, capacity) |
| `RefreshToken` | JWT refresh token storage with device tracking |
| `AuditLog` | Immutable security and operations audit trail |
| `WebhookEvent` | Idempotent webhook processing log |
| `PreparationSuggestion` | ML-generated prep recommendations with owner actions |

---

## 🧪 Testing

```bash
# Backend unit tests (Vitest)
cd backend
npm run test

# ML service tests (pytest)
cd ml-service
python -m pytest test_main.py -v

# Frontend TypeScript check
cd frontend
npx tsc --noEmit

# Frontend production build
cd frontend
npm run build
```

---

## 🐳 Docker

```bash
# Build and run all services
docker-compose up --build

# Individual service builds
docker build -t quickbite-backend ./backend
docker build -t quickbite-ml ./ml-service
docker build -t quickbite-frontend ./frontend
```

---

## 🌐 Deployment

### Frontend → Netlify
- Build command: `cd frontend && npm run build`
- Publish directory: `frontend/dist`
- See `netlify.toml` for SPA redirect configuration

### Backend → Render
- Build command: `cd backend && npm install && npm run build`
- Start command: `cd backend && node dist/server.js`
- Set all environment variables in Render dashboard
- See `render.yaml` for service configuration

### ML Service → Render
- Build command: `cd ml-service && pip install -r requirements.txt`
- Start command: `cd ml-service && uvicorn main:app --host 0.0.0.0 --port $PORT`

---

## 📁 Project Structure

```
QuickBite/
├── backend/
│   ├── src/
│   │   ├── config/           # Environment & production validation
│   │   ├── middleware/       # Auth (JWT), error handler
│   │   ├── models/           # Mongoose schemas (16 models)
│   │   ├── modules/          # Feature-grouped controllers & routes
│   │   │   ├── auth/         # Register, login, refresh, logout, favorites
│   │   │   ├── menu/         # CRUD, categories, availability toggles
│   │   │   ├── orders/       # Create, track, cancel, owner management
│   │   │   ├── payments/     # Razorpay integration, verify, refund, webhook
│   │   │   ├── pickup/       # Time-slot capacity management
│   │   │   ├── kitchen/      # KDS feed, intelligent queue, priority override
│   │   │   ├── inventory/    # Stock CRUD, recipes, waste, reorder suggestions
│   │   │   ├── analytics/    # Overview, forecasting, profitability, planner, reports
│   │   │   ├── settings/     # Canteen open/close, schedule, kitchen capacity
│   │   │   └── reviews/      # Customer ratings & menu item review summaries
│   │   ├── services/         # Audit logger, inventory service, time service
│   │   ├── sockets/          # Socket.IO with JWT auth & typed event broadcasting
│   │   ├── scripts/          # bootstrapOwner, seedProductionSafe
│   │   ├── utils/            # Pino logger
│   │   ├── app.ts            # Express app factory
│   │   ├── server.ts         # Startup with memory DB support & graceful shutdown
│   │   └── seed.ts           # Demo data seeder (dev only, --confirm-reset guard)
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── components/       # Navbar, Footer
│   │   ├── contexts/         # AuthContext, CartContext, SocketContext
│   │   ├── pages/
│   │   │   ├── auth/         # Login, Register
│   │   │   ├── customer/     # LandingPage, CartPage, OrderTracking, MyOrders
│   │   │   └── owner/        # 15 owner portal pages + OwnerLayout
│   │   ├── services/         # API client (auto refresh), Razorpay SDK loader
│   │   ├── types/            # Full TypeScript interfaces
│   │   └── App.tsx           # Router with protected owner routes
│   └── package.json
├── ml-service/
│   ├── main.py               # FastAPI endpoints (forecast, recommendations, queue)
│   ├── models.py             # Pydantic request/response models
│   ├── requirements.txt
│   └── test_main.py          # pytest suite (5 tests)
├── docker-compose.yml
├── render.yaml
├── netlify.toml
└── README.md
```

---

## 📜 Backend API Scripts

```bash
npm run dev              # Start dev server with tsx watch
npm run build            # TypeScript compilation
npm run start            # Production start (node dist/server.js)
npm run seed:demo        # Seed demo data (--confirm-reset required, dev only)
npm run seed:production-safe  # Safe production seeder (additive, no destructive ops)
npm run bootstrap:owner  # Create initial owner account
npm run test             # Run Vitest test suite
```

---

## 🏆 Quality Standards

- **TypeScript strict mode** — 0 errors in both frontend and backend
- **Vite production build** — 2066 modules transformed, optimized bundle
- **Real payment integration** — Razorpay server-side order creation with HMAC verification
- **Honest ML** — Three-tier data sufficiency labeling, no fabricated metrics
- **Security-first** — Production startup validation refuses weak/demo credentials
- **Real-time** — Socket.IO bidirectional updates for orders, menu changes, canteen status
- **Audit compliance** — Immutable log of all sensitive operations

---

**Built with ❤️ by QuickBite Engineering**
