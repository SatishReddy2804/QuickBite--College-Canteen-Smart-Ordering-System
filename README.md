# QuickBite — Smart College Canteen Management & Intelligence Platform
### *Smart Ordering. Less Waiting. Better Dining.*

QuickBite is a commercial-grade, full-stack food-tech operating system engineered for campus dining. It brings together real-time customer ordering, multi-view Kitchen Display Systems (KDS), dynamic queue optimization, inventory & recipe tracking, Razorpay payment verification, and honest machine learning demand forecasting.

---

## Core Architecture: Two Unified Portals

### 1. Customer Portal (`/`)
- **Smart Discovery & Recommendations:** Personalized *QuickBite Smart Picks* based on meal periods, order frequency, and dietary preferences.
- **Real-Time Menu Sync:** Instant visibility of new specials, pricing adjustments, and sold-out toggles via Socket.IO without refreshing.
- **Smart Cart & Pickup Reservations:** Server-validated pricing, special instructions, and choice between **Collect ASAP** or reserving a capacity-protected **15-minute Pickup Slot**.
- **Payments & Live Order Tracking:** Razorpay Test integration (with local Dev Simulator fallback), live stage tracking (`PLACED` → `CONFIRMED` → `PREPARING` → `READY` → `COMPLETED`), prominent Pickup Token (`T-XX`), and QR Verification Code.

### 2. Owner Portal (`/owner/*`)
- **Executive Overview:** Real-time revenue, gross contribution, margin percentage, active orders, and weekly trend charts.
- **Live Orders Command:** Searchable, filterable order registry with customer details, verified payment badges, stage controls, and QR pickup verification.
- **Kitchen Display System (KDS):** Touch-optimized screens featuring three views:
  1. **Order Tickets** (Individual customer orders with timers & customizations)
  2. **Prep Batches** (Grouped item batches e.g. *6 Veg Burgers* while keeping order identities intact)
  3. **Pickup Handover** (Ready orders awaiting student collection)
- **Intelligent Queue Scheduler:** Multi-factor priority scoring with automatic starvation prevention for waiting tickets.
- **Menu & Inventory Control:** Instant Socket.IO menu broadcasting, raw material tracking, recipe mappings, low-stock alerts, and food waste tracking.
- **QuickBite Intelligence:**
  - **AI Prep Planner:** *"What Should I Prepare Today?"* batch planning by meal period with operational timeline.
  - **Demand Forecasting:** Scikit-learn time-series forecasting with transparent MAE, RMSE, MAPE validation metrics.
  - **Profitability Intelligence:** Unit economics calculating selling price, variable cost, gross contribution, and low-margin warnings.

---

## Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS, Lucide React, Recharts, Socket.IO Client |
| **Backend API** | Node.js, Express, TypeScript, Mongoose (MongoDB), Socket.IO, JWT, bcryptjs, Zod, Helmet, Pino |
| **ML Microservice** | Python 3.11+, FastAPI, Uvicorn, Scikit-learn, Pandas, NumPy, Pydantic |
| **Infrastructure** | Docker, Docker Compose, Netlify (`netlify.toml`), Render (`render.yaml`) |

---

## Quick Start

### 1. Run via Docker Compose
```bash
docker compose up --build
```
- **Node Backend:** `http://localhost:5000`
- **Python ML Service:** `http://localhost:8000`
- **MongoDB:** `mongodb://localhost:27017/quickbite`

Then start the frontend:
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

### 2. Demo Credentials (After Running `cd backend && npm run seed`)
- **Owner Portal:** `owner@quickbite.com` / `QuickBiteAdmin2026!`
- **Customer Portal:** `rohit@campus.edu` / `Student123!`

---

## Project Documentation
- [`PROJECT_AUDIT.md`](PROJECT_AUDIT.md) — Workspace & architecture audit
- [`SYSTEM_ARCHITECTURE.md`](SYSTEM_ARCHITECTURE.md) — Multi-tier architecture & event diagrams
- [`IMPLEMENTATION_PLAN.md`](IMPLEMENTATION_PLAN.md) — Execution milestones
- [`DATABASE_SCHEMA.md`](DATABASE_SCHEMA.md) — Mongoose collections & indexing
- [`API_DOCUMENTATION.md`](API_DOCUMENTATION.md) — REST endpoints & Socket.IO protocol
- [`ML_MODEL_REPORT.md`](ML_MODEL_REPORT.md) — Machine learning models & algorithmic honesty
- [`SECURITY_CHECKLIST.md`](SECURITY_CHECKLIST.md) — RBAC, payments, and security invariants
- [`DEPLOYMENT_GUIDE.md`](DEPLOYMENT_GUIDE.md) — Render, Netlify, and Atlas production instructions
- [`TESTING_REPORT.md`](TESTING_REPORT.md) — Automated verification & test coverage
