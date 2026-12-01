<div align="center">

# QuickBite

### Smart Ordering. Less Waiting. Better Dining.

A full-stack smart college canteen platform with separate customer and owner portals. QuickBite combines digital menu browsing, ordering, kitchen operations, live updates, inventory workflows, payment integration, and data-informed canteen planning.

[![Live Application](https://img.shields.io/badge/Live%20Application-Open-16A34A?style=for-the-badge&logo=netlify&logoColor=white)](https://quickbite4clg.netlify.app)
[![GitHub](https://img.shields.io/badge/GitHub-Repository-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/SatishReddy2804/QuickBite--College-Canteen-Smart-Ordering-System)
[![Backend](https://img.shields.io/badge/Backend-Render-5B3DF5?style=for-the-badge&logo=render&logoColor=white)](https://quickbite-college-canteen-smart-ordering.onrender.com)

![React](https://img.shields.io/badge/React-18.3.1-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9.3-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-20-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-4.22.3-000000?style=for-the-badge&logo=express&logoColor=white)
![Mongoose](https://img.shields.io/badge/Mongoose-8.24.8-880000?style=for-the-badge&logo=mongoose&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.11-3776AB?style=for-the-badge&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-%3E%3D0.115-009688?style=for-the-badge&logo=fastapi&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?style=for-the-badge&logo=docker&logoColor=white)

</div>

---

## Contents

- [Overview](#project-overview)
- [Problem and Solution](#problem-and-solution)
- [Features and Modules](#features-and-modules)
- [Technology Stack](#technology-stack)
- [Architecture and Workflows](#architecture-and-workflows)
- [Database](#database-architecture)
- [API Reference](#api-reference)
- [Project Structure](#project-structure)
- [Local Setup](#local-development-setup)
- [Docker](#docker-setup)
- [Deployment](#production-deployment)
- [Environment Variables](#environment-variables)
- [Testing and Status](#testing-and-implementation-status)
- [Documentation](#project-documentation)
- [Security](#security)
- [Contributing](#contributing)
- [License](#license)

## Project Overview

QuickBite digitizes the day-to-day experience of a college canteen. Customers use the public portal to explore food items, filter by category or dietary type, build a cart, submit orders, choose an available pickup option, and follow order progress. Canteen owners use a protected operations portal to manage the menu, monitor orders, coordinate kitchen preparation, manage ingredients, review payments, and understand sales and demand signals.

The system has three cooperating parts:

- **Frontend:** React and TypeScript customer and owner experiences.
- **Backend:** Node.js, Express, and TypeScript API for authentication, business rules, persistence, payments, and real-time events.
- **Intelligence service:** Python and FastAPI service for demand forecasting, food recommendations, and a workload-based queue-estimate endpoint.

QuickBite is intended for students and other canteen customers, canteen owners, and kitchen staff who need a shared view of orders and operations.

## Problem and Solution

Traditional campus canteens often depend on counter ordering and manual coordination. Customers may not know which items are available, while owners may have limited visibility into order queues, ingredient levels, preparation requirements, and sales patterns.

| Canteen challenge | QuickBite capability |
|---|---|
| Counter-based menu discovery | Digital menu, categories, search, and dietary filters |
| Unclear item availability | Owner-controlled availability and sold-out updates broadcast to connected clients |
| Manual order coordination | Centralized order management and owner order workspace |
| Limited order visibility | Customer order history, order details, and live status events |
| Kitchen workload coordination | Kitchen Display System views and priority-based queue |
| Scheduled pickup coordination | Pickup windows with capacity-aware reservation logic |
| Ingredient tracking | Inventory, recipes, stock movements, and reservation/consumption workflows |
| Limited demand insight | Historical-sales forecasting, recommendation scoring, and preparation suggestions |
| Limited operational visibility | Sales reports, profitability summaries, payment records, and audit history |

## Features and Modules

### Customer Portal

- Customer registration and login.
- Menu and category browsing, item search, and dietary filtering.
- Item details including description, allergens, preparation time, special status, and price where available.
- Cart quantity management and order submission.
- ASAP or scheduled pickup selection where available.
- Order history, order details, and real-time status updates.
- QR/manual pickup token workflow.
- Menu ratings and reviews.
- Recommendation sections based on menu and customer-history signals.

### Owner Portal

- Protected owner dashboard and owner-only API operations.
- Menu and category creation, editing, archiving, pricing, availability, and sold-out controls.
- Live order monitoring and order lifecycle updates.
- Kitchen ticket, preparation-batch, and pickup-handover views.
- Priority-based queue and owner priority override.
- Ingredient inventory, recipe mappings, stock movements, reorder suggestions, and food-waste records.
- Preparation suggestions, demand forecasts, profitability summaries, sales reports, payment records, and audit logs.
- Canteen open/close status, schedule, closure message, and kitchen-capacity settings.

### Real-Time Communication

Socket.IO broadcasts menu creation, updates, and availability changes. Owner and kitchen clients join role-specific rooms; authenticated users join their own customer room. Order-room subscription is checked against the order's customer or the owner role. Order creation and status changes are emitted to relevant rooms.

### Order and Kitchen Operations

Order creation validates menu identifiers and availability, recalculates prices from database records, applies the configured 5% tax, and stores an order snapshot. The flow supports idempotency keys, pickup-slot reservation, recipe-based ingredient reservation, and compensating release logic when order persistence fails. Owner status changes follow an allowed-transition map. The KDS provides customer-order, preparation-batch, and pickup-handover views.

### Inventory and Recipes

Owners can create and adjust ingredient records, configure recipe requirements for menu items, inspect stock movements, and record waste. When recipe mappings exist, order creation reserves required ingredients. The order lifecycle can consume reserved quantities when preparation/confirmation begins or release unconsumed reservations on cancellation. Automation therefore depends on owner-configured recipes and stock data.

### Payments

The backend integrates the Razorpay SDK for server-side gateway order creation and payment signature verification. A raw-body webhook route supports HMAC verification. Pay-at-counter and a development-only payment simulation path are also represented. Production configuration validation requires payment credentials unless counter-only operation is explicitly enabled.

> **Payment note:** The code contains the Razorpay integration, but successful live-gateway transactions depend on valid provider credentials, webhook configuration, and external account setup. Razorpay test credentials are not live-payment credentials.

### Analytics and Python Intelligence

The FastAPI service exposes three endpoints:

- **Demand forecast (`POST /forecast`):** Uses item sales history and target-day context. It reports `INSUFFICIENT_DATA`, `BASELINE_HEURISTIC`, or `TRAINED_MODEL`. With sufficient history, it uses a chronological feature split and Random Forest regressor when scikit-learn is available; a NumPy Ridge regression fallback is present. MAE, RMSE, and MAPE are returned where calculable.
- **Recommendations (`POST /recommendations`):** Scores available items using order frequency/recency, meal-period fit, dietary preferences, category affinity, popularity, rating, and special-item signals. Customers without history use a cold-start popularity strategy.
- **Queue estimate (`POST /queue-predict`):** Computes a deterministic workload/batching estimate. The current Node.js `/api/v1/kitchen/queue` controller uses its own deterministic priority/ETA logic; it does not call this FastAPI queue endpoint in the inspected source snapshot.

The Node backend calls the ML service for demand forecasts, preparation-planner forecasts, and recommendations. If forecasting cannot reach the ML service, the backend returns an empirical fallback based on MongoDB sales history. The implementation reports data sufficiency rather than inventing model accuracy.

## Technology Stack

Versions are taken from the committed lockfiles or Docker base images in the supplied repository archive. Python requirements specify minimum versions rather than a lockfile, so exact installed Python package versions are not asserted.

### Technology badges

![React](https://img.shields.io/badge/React-18.3.1-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![React Router](https://img.shields.io/badge/React_Router-7.18.5-CA4245?style=for-the-badge&logo=reactrouter&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6.4.6-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9.3-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4.19-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-20%20Docker%20base-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-4.22.3-000000?style=for-the-badge&logo=express&logoColor=white)
![Mongoose](https://img.shields.io/badge/Mongoose-8.24.8-880000?style=for-the-badge&logo=mongoose&logoColor=white)
![Socket.IO](https://img.shields.io/badge/Socket.IO-4.8.4-010101?style=for-the-badge&logo=socketdotio&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.11%20Docker%20base-3776AB?style=for-the-badge&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-%3E%3D0.115-009688?style=for-the-badge&logo=fastapi&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?style=for-the-badge&logo=docker&logoColor=white)
![Netlify](https://img.shields.io/badge/Netlify-Frontend-00C7B7?style=for-the-badge&logo=netlify&logoColor=white)
![Render](https://img.shields.io/badge/Render-Backend%20%26%20ML-5B3DF5?style=for-the-badge&logo=render&logoColor=white)

| Category | Technology | Verified version / declaration | Purpose |
|---|---|---:|---|
| Frontend | React / React DOM | 18.3.1 | User interface |
| Routing | React Router DOM | 7.18.5 (lockfile) | Client-side routes |
| Frontend | TypeScript | 5.9.3 (lockfile) | Type checking |
| Build | Vite | 6.4.6 (frontend lockfile) | Development and production build |
| Styling | Tailwind CSS | 3.4.19 (lockfile) | Utility styling |
| Charts | Recharts | 2.15.4 (lockfile) | Dashboard charts |
| Icons | Lucide React | 0.473.0 (lockfile) | UI icons |
| QR rendering | qrcode.react | 4.2.0 (lockfile) | QR display |
| Real-time client | Socket.IO Client | 4.8.4 (lockfile) | Browser events |
| Runtime | Node.js | 20-alpine Docker base | Backend runtime |
| API | Express | 4.22.3 (lockfile) | REST API |
| ODM | Mongoose | 8.24.8 (lockfile) | MongoDB models and persistence |
| Real-time server | Socket.IO | 4.8.4 (lockfile) | Live server events |
| Validation | Zod | 3.25.76 (lockfile) | Request validation |
| Authentication | jsonwebtoken | 9.0.3 (lockfile) | JWT operations |
| Password hashing | bcryptjs | 2.4.3 (lockfile) | Password hashing |
| Security headers | Helmet | 8.3.0 (lockfile) | HTTP hardening |
| Payments | Razorpay SDK | 2.9.8 (lockfile) | Payment gateway operations |
| Python runtime | Python | 3.11-slim Docker base | ML service runtime |
| ML API | FastAPI | `>=0.115.0` | Python HTTP API |
| ML packages | NumPy, pandas, scikit-learn, XGBoost, joblib | Minimum versions in `requirements.txt` | Data processing and model execution |
| Backend tests | Vitest | 3.2.7 (lockfile) | Unit/invariant tests |
| ML tests | pytest | `>=8.3.0` | Python tests |
| Frontend hosting | Netlify | `netlify.toml` | Frontend hosting |
| Backend and ML hosting | Render | `render.yaml` | Docker web services |
| Database | MongoDB | MongoDB 7.0 local Compose image; Atlas provider-managed | Document database |

## Architecture and Workflows

### System architecture

```mermaid
flowchart TD
    subgraph Client[Client Layer]
        C[Customer]
        O[Canteen Owner]
        FE[React and TypeScript Frontend\nCustomer Portal and Owner Portal]
        C --> FE
        O --> FE
    end
    subgraph Application[Application Layer - Render]
        API[Node.js and Express REST API]
        SIO[Socket.IO Server]
        MOD[Auth, Menu, Orders, Payments, Kitchen, Inventory, Analytics]
        FE -->|HTTPS REST| API
        FE <-->|WebSocket or polling| SIO
        API --> MOD
        SIO --> MOD
    end
    subgraph Intelligence[Intelligence Layer - Render]
        ML[Python FastAPI\nForecasting and Recommendations]
        MOD -->|Forecast and recommendation requests| ML
    end
    subgraph Data[Data Layer]
        DB[(MongoDB Atlas)]
        MOD <-->|Mongoose reads and writes| DB
    end
    RZ[Razorpay] <--> MOD
    NET[Netlify Hosting] -. serves .-> FE
```

The frontend uses HTTP for API calls and Socket.IO for live events. The Node backend persists application data in MongoDB and calls FastAPI for forecasting and recommendations. Razorpay is an external payment integration.

### Customer workflow

```mermaid
flowchart TD
    A[Open QuickBite] --> B{Authenticated?}
    B -->|No| C[Register or Login]
    B -->|Yes| D[Browse Menu]
    C --> D
    D --> E[Search, Filter and Select Items]
    E --> F[Add to Cart]
    F --> G[Choose ASAP or Scheduled Pickup]
    G --> H[Submit Order]
    H --> I[Backend Validates Items and Calculates Total]
    I --> J{Payment Choice}
    J -->|Razorpay configured| K[Gateway Checkout and Verification]
    J -->|Counter| L[Pay at Counter]
    J -->|Development only| M[Payment Simulator]
    K --> N[Order Confirmation and Tracking]
    L --> N
    M --> N
    N --> O[Live Status Updates]
    O --> P[Collect Ready Order]
```

### Owner workflow

```mermaid
flowchart TD
    A[Owner Login] --> B[Owner Dashboard]
    B --> C[Manage Menu and Categories]
    B --> D[Monitor Incoming Orders]
    D --> E[Kitchen Display and Priority Queue]
    E --> F[Prepare Items]
    F --> G[Mark Order Ready]
    G --> H[Verify QR or Pickup Token]
    H --> I[Complete Handover]
    B --> J[Inventory, Recipes and Waste]
    B --> K[Forecasting and Preparation Planner]
    B --> L[Payments, Sales and Profitability]
    B --> M[Settings and Audit Logs]
```

### Database entity relationships

MongoDB collections are defined through Mongoose models. The links below represent ObjectId references (`ref`), not SQL foreign-key constraints. Order items and recipe ingredients are embedded subdocuments.

| Model | Purpose |
|---|---|
| `User` | Customer and owner accounts, preferences, and favorites |
| `Category` | Menu categories and meal periods |
| `MenuItem` | Food catalog, prices, dietary tags, and availability |
| `Order` | Order snapshot, customer, status, payment state, and pickup data |
| `Payment` | Gateway and counter payment records |
| `PickupSlot` | Scheduled pickup capacity |
| `Inventory` | Ingredient quantities, costs, and reorder threshold |
| `InventoryMovement` | Stock movement history |
| `Recipe` | Ingredient requirements for menu items |
| `PreparationSuggestion` | Forecast-based preparation suggestions and owner decisions |
| `WasteRecord` | Food waste records and estimated cost |
| `Review` | Customer ratings and comments |
| `RefreshToken` | Hashed refresh-token records and revocation metadata |
| `AuditLog` | Operational and security audit events |
| `WebhookEvent` | Payment webhook event records |
| `CanteenSettings` | Canteen status, schedule, and kitchen capacity |

```mermaid
erDiagram
    USER ||--o{ ORDER : places
    USER ||--o{ PAYMENT : makes
    USER ||--o{ REVIEW : writes
    USER ||--o{ REFRESH_TOKEN : owns
    USER ||--o{ AUDIT_LOG : acts_in
    CATEGORY ||--o{ MENU_ITEM : groups
    MENU_ITEM ||--o{ ORDER_ITEM : referenced_by
    ORDER ||--o| PAYMENT : records
    ORDER ||--o{ REVIEW : receives
    ORDER }o--o| PICKUP_SLOT : reserves
    MENU_ITEM ||--o| RECIPE : configured_with
    INVENTORY ||--o{ RECIPE_INGREDIENT : used_by
    INVENTORY ||--o{ INVENTORY_MOVEMENT : tracks
    ORDER ||--o{ INVENTORY_MOVEMENT : causes
    USER ||--o{ INVENTORY_MOVEMENT : performs
    MENU_ITEM ||--o{ PREPARATION_SUGGESTION : planned_for
    MENU_ITEM ||--o{ WASTE_RECORD : may_reference
```

`ORDER_ITEM` and `RECIPE_INGREDIENT` are embedded structures, not separate collections. `CanteenSettings` and `WebhookEvent` have no direct model reference to another collection in the inspected schemas.

### Production deployment architecture

```mermaid
flowchart TD
    GH[GitHub Repository] -->|Deployment source| NF[Netlify Frontend]
    GH -->|Deployment source| RB[Render Backend Docker Service]
    GH -->|Deployment source| RM[Render ML Docker Service]
    U[Customer or Owner Browser] -->|HTTPS| NF
    NF -->|REST API and Socket.IO| RB
    RB -->|Mongoose| DB[(MongoDB Atlas)]
    RB -->|Internal HTTP| RM
    RB <-->|Payment API and webhook| RZ[Razorpay]
```

## Database Architecture

The application uses MongoDB and Mongoose. Collection names are generated from the model names unless explicitly configured. The principal relationships are shown in the ER diagram above; the full field reference is in [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md).

## API Reference

**Node API base path:** `/api/v1` · **Authentication:** Bearer JWT for protected routes. The following **57 registered HTTP routes** are derived from `backend/src/app.ts` and `backend/src/modules/*/*.routes.ts`; access labels describe route middleware, and controllers may apply additional ownership checks.

### Authentication

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | `/auth/register` | Public | Register customer |
| POST | `/auth/login` | Public | Customer/owner login |
| POST | `/auth/refresh` | Refresh token | Refresh access token |
| GET | `/auth/me` | Authenticated | Current user |
| POST | `/auth/logout` | Optional authentication | Logout/revoke refresh session |
| GET | `/auth/favorites` | Authenticated | List favorites |
| POST | `/auth/favorites/:menuItemId` | Authenticated | Toggle favorite |

### Menu

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/menu` | Public | Browse/filter menu |
| GET | `/menu/categories` | Public | List active categories |
| GET | `/menu/:id` | Public | Menu item detail |
| POST | `/menu` | Owner | Create menu item |
| PUT | `/menu/:id` | Owner | Update menu item |
| PATCH | `/menu/:id/availability` | Owner | Change availability |
| DELETE | `/menu/:id` | Owner | Archive menu item |
| POST | `/menu/categories` | Owner | Create category |

### Orders

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | `/orders` | Authenticated | Place order |
| GET | `/orders/my` | Authenticated | Customer order history |
| GET | `/orders/owner/all` | Owner | Owner order list |
| PATCH | `/orders/:id/status` | Owner | Change order status |
| POST | `/orders/verify-pickup` | Owner | Verify QR/manual pickup token |
| GET | `/orders/:id` | Authenticated | Read authorized order |
| POST | `/orders/:id/cancel` | Authenticated | Cancel where permitted |

### Payments

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | `/payments/create-order` | Authenticated | Create gateway/simulator order |
| POST | `/payments/verify` | Authenticated | Verify Razorpay signature |
| POST | `/payments/mark-failed` | Authenticated | Record failed/cancelled payment |
| POST | `/payments/pay-at-counter` | Authenticated | Select counter payment |
| POST | `/payments/simulate-success` | Authenticated; development only | Simulate payment where enabled |
| GET | `/payments/summary` | Owner | Payment summary |
| GET | `/payments/owner/list` | Owner | Owner payment records |
| POST | `/payments/:id/refund` | Owner | Initiate refund |
| POST | `/payments/webhook` | Razorpay webhook | Process raw-body provider webhook |

### Pickup, kitchen, and inventory

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/pickup/slots` | Public | List pickup slots |
| GET | `/kitchen/kds` | Owner | Kitchen display feed |
| GET | `/kitchen/queue` | Owner | Priority queue and wait indicators |
| PATCH | `/kitchen/queue/:orderId/override` | Owner | Override queue priority |
| GET | `/inventory` | Owner | List stock |
| POST | `/inventory` | Owner | Create ingredient |
| PUT | `/inventory/:id` | Owner | Update/restock ingredient |
| GET | `/inventory/movements` | Owner | Stock movement history |
| GET | `/inventory/reorder-suggestions` | Owner | Reorder suggestions |
| GET | `/inventory/recipes` | Owner | List recipe mappings |
| POST | `/inventory/recipes` | Owner | Save recipe mapping |
| GET | `/inventory/waste` | Owner | List waste records |
| POST | `/inventory/waste` | Owner | Record waste |

### Analytics, settings, and reviews

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/analytics/recommendations` | Optional authentication | Menu recommendations |
| GET | `/analytics/overview` | Owner | Dashboard metrics |
| GET | `/analytics/planner` | Owner | Preparation suggestions |
| POST | `/analytics/planner/action` | Owner | Update suggestion decision |
| GET | `/analytics/forecasting` | Owner | Demand forecast |
| GET | `/analytics/profitability` | Owner | Menu-item profitability |
| GET | `/analytics/reports/sales` | Owner | Sales report/CSV |
| GET | `/analytics/audit-logs` | Owner | Audit records |
| GET | `/settings/canteen` | Public | Canteen status and schedule |
| PUT | `/settings/canteen` | Owner | Update canteen settings |
| GET | `/reviews/summary` | Public | Rating summary |
| GET | `/reviews/menu/:menuItemId` | Public | Menu reviews |
| POST | `/reviews` | Authenticated | Submit review |

### Python ML service

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/health` | Service health and dependency status |
| POST | `/forecast` | Demand forecasting and validation metrics |
| POST | `/recommendations` | Personalized/cold-start recommendations |
| POST | `/queue-predict` | Workload-based queue estimate |

## Project Structure

```text
QuickBite/
├── frontend/
│   ├── src/
│   │   ├── components/layout/
│   │   ├── contexts/              # Auth, cart, Socket.IO
│   │   ├── pages/
│   │   │   ├── auth/
│   │   │   ├── customer/
│   │   │   └── owner/
│   │   ├── services/               # API client and Razorpay loader
│   │   ├── types/
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── package.json
│   ├── package-lock.json
│   ├── tailwind.config.js
│   ├── tsconfig.json
│   └── vite.config.ts
├── backend/
│   ├── src/
│   │   ├── __tests__/
│   │   ├── config/
│   │   ├── middleware/
│   │   ├── models/                 # 16 Mongoose models
│   │   ├── modules/                # Auth, menu, orders, payments, etc.
│   │   ├── scripts/                # Owner bootstrap and safe seed
│   │   ├── services/               # Audit, inventory, time
│   │   ├── sockets/
│   │   ├── utils/
│   │   ├── app.ts
│   │   ├── seed.ts
│   │   └── server.ts
│   ├── Dockerfile
│   ├── package.json
│   ├── package-lock.json
│   └── tsconfig.json
├── ml-service/
│   ├── Dockerfile
│   ├── main.py
│   ├── models.py
│   ├── requirements.txt
│   └── test_main.py
├── API_DOCUMENTATION.md
├── DATABASE_SCHEMA.md
├── DEPLOYMENT_GUIDE.md
├── IMPLEMENTATION_PLAN.md
├── IMPLEMENTATION_TRACKER.md
├── MISSING_MODULES_REPORT.md
├── ML_MODEL_REPORT.md
├── PROJECT_AUDIT.md
├── PROJECT_COMPLETION_AUDIT.md
├── SECURITY_CHECKLIST.md
├── SECURITY_REMEDIATION_REPORT.md
├── SYSTEM_ARCHITECTURE.md
├── TESTING_REPORT.md
├── docker-compose.yml
├── netlify.toml
├── render.yaml
├── .dockerignore
├── .env.example
├── .gitignore
└── README.md
```

## Local Development Setup

### Prerequisites

- Node.js 20 and npm.
- Python 3.11.
- Git.
- MongoDB Atlas, local MongoDB, or MongoDB Memory Server for development.

### 1. Clone the repository

```bash
git clone https://github.com/SatishReddy2804/QuickBite--College-Canteen-Smart-Ordering-System.git
cd QuickBite--College-Canteen-Smart-Ordering-System
```

### 2. Install dependencies

```bash
cd frontend
npm ci
cd ../backend
npm ci
cd ../ml-service
python -m venv .venv
```

Activate the Python environment:

```powershell
# Windows PowerShell
.venv\Scripts\Activate.ps1
```

```bash
# macOS / Linux
source .venv/bin/activate
```

Then install Python requirements:

```bash
pip install -r requirements.txt
```

### 3. Configure the frontend

Create `frontend/.env`:

```env
VITE_API_URL=http://localhost:5000/api/v1
VITE_SOCKET_URL=http://localhost:5000
VITE_ENABLE_DEV_PAYMENT_SIMULATOR=true
```

`VITE_API_URL` must include `/api/v1` because the frontend API client appends module paths such as `/auth/login`.

### 4. Configure the backend

Create `backend/.env` for local development:

```env
NODE_ENV=development
PORT=5000
USE_MEMORY_DB=true
JWT_ACCESS_SECRET=replace_with_a_random_secret_at_least_32_characters
JWT_REFRESH_SECRET=replace_with_another_random_secret_at_least_32_characters
CORS_ORIGIN=http://localhost:5173
SOCKET_CORS_ORIGIN=http://localhost:5173
ML_SERVICE_URL=http://localhost:8000
ENABLE_DEV_PAYMENT_SIMULATOR=true
CAMPUS_TIMEZONE=Asia/Kolkata
```

For persistent local storage, set `MONGODB_URI` to a local MongoDB or Atlas connection string and do not enable the in-memory database. `USE_MEMORY_DB=true` is supported only outside production; the backend starts MongoDB Memory Server and seeds development data. In-memory data is lost when the process stops.

To create an owner account, set `OWNER_INIT_EMAIL`, `OWNER_INIT_PASSWORD`, and optionally `OWNER_INIT_NAME`, then run this from `backend/`:

```bash
npm run bootstrap:owner
```

The script connects to the database specified by `MONGODB_URI`. Use the same database as the deployed backend if you intend to provision the hosted owner account. Never share passwords or database connection strings in public files.

### 5. Run the three services

**Terminal 1 — ML service (from `ml-service/`):**

```bash
python -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

**Terminal 2 — Backend (from `backend/`):**

```bash
npm run dev
```

**Terminal 3 — Frontend (from `frontend/`):**

```bash
npm run dev
```

Open the Vite URL printed in the terminal (normally `http://localhost:5173`). The customer portal is at `/`; owner pages are under `/owner` and require an OWNER account.

## Docker Setup

`docker-compose.yml` defines MongoDB 7.0 with a named volume, the Python ML service on port `8000`, and the Node backend on port `5000`.

```bash
docker compose up --build
```

Stop the stack:

```bash
docker compose down
```

Remove the local database volume only if you intentionally want to delete its data:

```bash
docker compose down -v
```

> **Docker security note:** The inspected Compose file contains hard-coded development JWT values and a fixed CORS example. Do not use those values for shared or production environments. Replace them with securely injected environment variables before using Compose beyond isolated local development. The Compose file uses a local MongoDB container; it is separate from the hosted MongoDB Atlas database.

Docker execution was not verified during this README generation session.

## Production Deployment

| Component | Platform/configuration | Responsibility |
|---|---|---|
| Frontend | Netlify | React/Vite customer and owner application |
| Backend | Render Docker web service | Node.js/Express API and Socket.IO |
| ML service | Render Docker web service | Python FastAPI forecasting and recommendation service |
| Database | MongoDB Atlas | Persistent application data |
| Payments | Razorpay | External payment gateway |
| Source | GitHub | Version control and deployment source |

- **Live application:** [quickbite4clg.netlify.app](https://quickbite4clg.netlify.app)
- **Backend API:** [quickbite-college-canteen-smart-ordering.onrender.com](https://quickbite-college-canteen-smart-ordering.onrender.com)
- **GitHub:** [QuickBite repository](https://github.com/SatishReddy2804/QuickBite--College-Canteen-Smart-Ordering-System)

The Netlify configuration uses `frontend` as its base directory, runs `npm ci && npm run build`, publishes `dist`, and rewrites application routes to `index.html`. The Render Blueprint defines Docker services for the backend and ML service. Backend environment configuration supplies the MongoDB connection string, ML service URL, CORS origins, JWT secrets, and payment settings. Razorpay secrets belong on the backend only, never in frontend build variables.

## Environment Variables

Only variables read by the current source are listed below. Never place real values in README files or commit secret-bearing environment files.

### Frontend (`frontend/.env`)

| Variable | Purpose | Sensitive? |
|---|---|---|
| `VITE_API_URL` | Node API base URL; include `/api/v1` | No |
| `VITE_SOCKET_URL` | Socket.IO server origin | No |
| `VITE_ENABLE_DEV_PAYMENT_SIMULATOR` | Development simulator UI flag | No; development only |

`VITE_APP_NAME` and `VITE_RAZORPAY_KEY_ID` appear in the root example template but are not read by the inspected frontend source, so they are not listed as active frontend requirements.

### Backend (`backend/.env` / Render)

| Variable | Purpose | Sensitive? |
|---|---|---|
| `NODE_ENV` | Runtime and production-validation mode | No |
| `PORT` | HTTP server port | No |
| `MONGODB_URI` | MongoDB connection string | **Yes** |
| `USE_MEMORY_DB` | Enables in-memory MongoDB in non-production development | No |
| `JWT_ACCESS_SECRET` | Access-token signing secret | **Yes** |
| `JWT_REFRESH_SECRET` | Refresh-token signing secret | **Yes** |
| `JWT_ACCESS_EXPIRY` | Access-token lifetime | No |
| `JWT_REFRESH_EXPIRY` | Refresh-token lifetime | No |
| `CORS_ORIGIN` | Comma-separated allowed browser origins | No |
| `SOCKET_CORS_ORIGIN` | Allowed Socket.IO browser origins | No |
| `ML_SERVICE_URL` | FastAPI service base URL | No |
| `RAZORPAY_KEY_ID` | Razorpay API key identifier | Public identifier; configure server-side |
| `RAZORPAY_KEY_SECRET` | Razorpay API secret | **Yes** |
| `RAZORPAY_WEBHOOK_SECRET` | Webhook signature secret | **Yes** |
| `ALLOW_COUNTER_ONLY_PAYMENTS` | Allows production without gateway credentials when explicitly enabled | No |
| `ENABLE_DEV_PAYMENT_SIMULATOR` | Requests development simulator; code disables it in production | No; development only |
| `OWNER_INIT_EMAIL` | Initial owner account email | Configuration data |
| `OWNER_INIT_PASSWORD` | Initial owner bootstrap password | **Yes** |
| `OWNER_INIT_NAME` | Initial owner display name | No |
| `CAMPUS_TIMEZONE` | Campus scheduling timezone | No |
| `LOG_LEVEL` | Backend logger level | No |

### ML service

| Variable | Purpose | Sensitive? |
|---|---|---|
| `PORT` | FastAPI listening port | No |
| `PYTHON_ENV` | Deployment environment label | No |
| `CORS_ORIGINS` | Allowed origins for browser access to ML API | No |
| `DISABLE_SKLEARN` | Forces NumPy Ridge fallback | No |
| `FORCE_SKLEARN` | Allows scikit-learn loading on Windows when normally skipped | No |

## Testing and Implementation Status

### Tests present

| Area | Framework / command | Source | Coverage |
|---|---|---|---|
| Backend | Vitest — `npm test` | `backend/src/__tests__/core.test.ts` | 3 tests: Express app creation, 5% tax invariant, and queue starvation-prevention calculation |
| ML service | pytest — `python -m pytest -v test_main.py` | `ml-service/test_main.py` | 5 tests: health, insufficient-data forecast, baseline/trained forecast, recommendations, queue estimate and invalid input |
| Frontend | No frontend unit-test script found | — | `npm run build` performs TypeScript checking and Vite production bundling |

### Verification performed for this README

- **ML service:** `python -m pytest -q test_main.py` — **5 passed** in the inspected environment.
- **Backend install/build/tests:** Not completed in this run; `npm ci` did not finish before the execution timeout.
- **Frontend install/build:** Not run because dependency installation did not complete.
- **Docker:** Not run.

The repository's `TESTING_REPORT.md` records earlier successful backend compilation, backend tests, frontend production build, and ML tests. Those are historical report results, distinct from commands executed during this README generation.

### Implementation status

This table reflects the inspected source and route/controller wiring. It does not claim every hosted workflow has been independently tested end to end.

| Area | Status | Verified notes |
|---|---|---|
| Customer portal | PARTIAL | Menu, cart, order history, tracking, favorites/reviews and checkout paths exist; no comprehensive frontend E2E suite is included. |
| Owner portal | PARTIAL | Protected dashboard and operational pages exist; hosted access depends on an OWNER account in the deployed database. |
| Authentication/RBAC | COMPLETE | bcrypt hashing, JWT access/refresh handling, auth rate limiter, and OWNER route middleware are present. |
| Menu/category management | COMPLETE | Public reads and owner CRUD/availability routes are registered; mutations emit Socket.IO events. |
| Order lifecycle | PARTIAL | Server-side pricing, idempotency, transition checks, pickup/inventory reservation and rollback logic exist; concurrency behavior is not established by the small unit suite. |
| Real-time communication | PARTIAL | JWT-aware socket connection, role/user rooms, order-room ownership checks and event helpers exist; no dedicated automated Socket.IO integration test is included. |
| Kitchen queue/KDS | PARTIAL | KDS views and deterministic priority queue exist; the FastAPI queue-predict endpoint is not wired into the Node queue controller. |
| Payment integration | PARTIAL | Razorpay SDK, order creation, HMAC verification, webhook, counter-payment and refund routes exist; live provider operation depends on external credentials/configuration. |
| Pickup and QR/token verification | PARTIAL | Slot reservation and READY/single-use pickup checks exist; device/scanner workflows are not covered by automated E2E tests. |
| Inventory and recipes | PARTIAL | Recipe-dependent ingredient reservation, consumption/release, movement and waste records exist; automation depends on configured recipes and stock. |
| Forecasting/recommendations | PARTIAL | Backend integrates FastAPI with fallbacks; forecast quality depends on real sales history and ML service availability. |
| Preparation planner | PARTIAL | Uses sales history, forecasts, inventory/recipe capacity, waste signals, and owner action states; outputs depend on data availability. |
| Analytics/reports | PARTIAL | Overview, profitability, sales reports, CSV, payment and audit-log routes/pages exist; full report E2E validation is not included. |
| Deployment | PARTIAL | Netlify/Render configuration and Dockerfiles exist; live service state and production secrets must be checked in hosting dashboards. |

**Documentation freshness:** Some audit and tracker documents in this repository describe an earlier implementation state and conflict with later source code. For example, the completion audit and implementation tracker still list some security and module changes as missing or pending even though corresponding code is present. Treat those reports as historical review records; source files and route registrations were used as the basis for this README. Update the audit documents separately to keep project records consistent.

## Project Documentation

The following documents were present in the inspected repository archive:

| Document | Description |
|---|---|
| [API_DOCUMENTATION.md](API_DOCUMENTATION.md) | REST API and Socket.IO reference; compare endpoint paths with the source-derived API table above. |
| [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) | Mongoose collection and field documentation |
| [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md) | Local and hosted deployment instructions |
| [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) | Project stages and delivery plan |
| [IMPLEMENTATION_TRACKER.md](IMPLEMENTATION_TRACKER.md) | Implementation phase tracker; some statuses may predate later changes |
| [MISSING_MODULES_REPORT.md](MISSING_MODULES_REPORT.md) | Earlier missing/disconnected module findings |
| [ML_MODEL_REPORT.md](ML_MODEL_REPORT.md) | Forecasting, recommendation, and queue-intelligence notes |
| [PROJECT_AUDIT.md](PROJECT_AUDIT.md) | Architecture and project audit |
| [PROJECT_COMPLETION_AUDIT.md](PROJECT_COMPLETION_AUDIT.md) | Feature completion audit; some findings are stale relative to current code |
| [SECURITY_CHECKLIST.md](SECURITY_CHECKLIST.md) | Security review checklist |
| [SECURITY_REMEDIATION_REPORT.md](SECURITY_REMEDIATION_REPORT.md) | Earlier security findings; compare against current implementation |
| [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md) | System architecture reference |
| [TESTING_REPORT.md](TESTING_REPORT.md) | Historical build and test verification report |
| [.env.example](.env.example) | Environment variable names and configuration template; do not put secrets in public files |

## Security

The inspected source includes these controls:

- **Password handling:** Passwords are hashed with `bcryptjs`; password hashes are not returned in normal user responses.
- **Authentication:** JWT access and refresh-token flows are implemented. Refresh-token records store a hash and include expiry/revocation fields.
- **Authorization:** Owner routes use role middleware; public registration assigns `CUSTOMER`, not `OWNER`.
- **Input validation:** Zod schemas validate key menu, order, payment, and settings payloads.
- **HTTP protections:** Helmet, explicit CORS origin checks, general API rate limiting, and a stricter authentication limiter are configured.
- **Socket authorization:** Invalid supplied JWTs are rejected; owner, customer, and order rooms are assigned/checked according to role and order ownership.
- **Payment integrity:** Payment ownership, gateway-order matching, timing-safe HMAC comparison, webhook verification, and duplicate-event handling are implemented in the payment controller.
- **Audit logging:** Sensitive operational actions are written through an audit service that redacts sensitive-looking detail keys.
- **Production checks:** Startup validation checks database configuration, JWT secret strength, explicit CORS origins, and payment/simulator configuration.

These controls do not replace a security review, penetration test, dependency audit, or production configuration review.

> **Security reminder:** Never commit `.env` files, MongoDB credentials, JWT secrets, Razorpay secrets, or private API credentials to version control. Configure sensitive values through secure environment-variable settings on the deployment platform.

The inspected `docker-compose.yml` contains hard-coded development JWT values. They are intentionally not reproduced here. Replace them with environment-driven secrets before using Compose in a shared environment. The `.gitignore` excludes `.env`, `.env.local`, and `.env.*.local`; verify no secret-bearing files are tracked before publishing.

## Potential Future Enhancements

- Add frontend component and end-to-end tests for checkout, owner workflows, payment callbacks, and real-time events.
- Integrate the FastAPI queue-prediction endpoint into the Node queue workflow if model/service-based ETA is desired.
- Add distributed tracing, alerting, and operational dashboards across the Node and Python services.
- Expand concurrency and failure-injection testing for pickup capacity, inventory reservations, and cancellation.
- Add a formal OpenAPI specification generated from or validated against route definitions.
- Remove hard-coded values from Docker Compose and centralize local/production configuration.
- Add accessibility audits and broader responsive-device testing.

## Contributing

1. Fork the repository.
2. Create a focused branch: `git checkout -b feat/your-change`.
3. Implement the change and add/update relevant tests and documentation.
4. Run the relevant backend, frontend, and ML checks.
5. Open a pull request describing the motivation, implementation, verification, and configuration changes.

For changes involving payments, authentication, inventory, or order state, include authorization and failure-path tests wherever possible.

## License

No `LICENSE` file was present in the inspected repository archive. Until a license is added, do not assume that reuse or redistribution is granted under an open-source license.

---

<div align="center">

### QuickBite

**Smart Ordering. Less Waiting. Better Dining.**

[Open the Live Application](https://quickbite4clg.netlify.app) · [Explore the GitHub Repository](https://github.com/SatishReddy2804/QuickBite--College-Canteen-Smart-Ordering-System)

Thank you for exploring QuickBite.

</div>
