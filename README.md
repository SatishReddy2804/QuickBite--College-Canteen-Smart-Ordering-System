<div align="center">

# QuickBite – College Canteen Smart Ordering System

### *Smart Ordering. Faster Service. Better Campus Dining.*

A real-time college canteen ordering and management platform connecting students with canteen operations through synchronized Customer and Owner portals, digital payments, live kitchen workflows, and data-driven demand intelligence.

<br/>

[![Live Application](https://img.shields.io/badge/Live_App-quickbite4clg.netlify.app-10B981?style=for-the-badge&logo=netlify&logoColor=white)](https://quickbite4clg.netlify.app)
[![Backend API](https://img.shields.io/badge/Backend_API-Render-46E3B7?style=for-the-badge&logo=render&logoColor=0B132B)](https://quickbite-college-canteen-smart-ordering.onrender.com)
[![GitHub Repository](https://img.shields.io/badge/GitHub-QuickBite-0B132B?style=for-the-badge&logo=github&logoColor=white)](https://github.com/SatishReddy2804/QuickBite--College-Canteen-Smart-Ordering-System)
[![GitHub Last Commit](https://img.shields.io/github/last-commit/SatishReddy2804/QuickBite--College-Canteen-Smart-Ordering-System?style=for-the-badge&color=059669&logo=git&logoColor=white)](https://github.com/SatishReddy2804/QuickBite--College-Canteen-Smart-Ordering-System/commits)
[![GitHub Stars](https://img.shields.io/github/stars/SatishReddy2804/QuickBite--College-Canteen-Smart-Ordering-System?style=for-the-badge&color=F59E0B&logo=github&logoColor=white)](https://github.com/SatishReddy2804/QuickBite--College-Canteen-Smart-Ordering-System/stargazers)
[![GitHub Issues](https://img.shields.io/github/issues/SatishReddy2804/QuickBite--College-Canteen-Smart-Ordering-System?style=for-the-badge&color=3A506B&logo=github&logoColor=white)](https://github.com/SatishReddy2804/QuickBite--College-Canteen-Smart-Ordering-System/issues)

<br/>

**Frontend**

![React](https://img.shields.io/badge/React-18.3.1-61DAFB?style=for-the-badge&logo=react&logoColor=0B132B)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7.3-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6.0.7-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4.17-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![React Router](https://img.shields.io/badge/React_Router-7.1.3-CA4245?style=for-the-badge&logo=reactrouter&logoColor=white)
![Recharts](https://img.shields.io/badge/Recharts-2.15.0-22B5BF?style=for-the-badge&logo=chartdotjs&logoColor=white)

**Backend & Real-Time**

![Node.js](https://img.shields.io/badge/Node.js-20_Alpine-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Express.js](https://img.shields.io/badge/Express.js-4.21.2-000000?style=for-the-badge&logo=express&logoColor=white)
![Socket.IO](https://img.shields.io/badge/Socket.IO-4.8.1-010101?style=for-the-badge&logo=socketdotio&logoColor=white)
![Zod](https://img.shields.io/badge/Zod-3.24.1-3E67B1?style=for-the-badge&logo=zod&logoColor=white)
![JWT](https://img.shields.io/badge/JWT-9.0.2-000000?style=for-the-badge&logo=jsonwebtokens&logoColor=white)

**Database, Payments & AI/ML**

![MongoDB](https://img.shields.io/badge/MongoDB-Atlas_%2F_7.0-47A248?style=for-the-badge&logo=mongodb&logoColor=white)
![Mongoose](https://img.shields.io/badge/Mongoose-8.9.5-880000?style=for-the-badge&logo=mongoose&logoColor=white)
![Razorpay](https://img.shields.io/badge/Razorpay-2.9.8-0C2451?style=for-the-badge&logo=razorpay&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.11-3776AB?style=for-the-badge&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-%3E%3D0.115.0-009688?style=for-the-badge&logo=fastapi&logoColor=white)
![scikit-learn](https://img.shields.io/badge/scikit--learn-%3E%3D1.5.0-F7931E?style=for-the-badge&logo=scikitlearn&logoColor=white)

**DevOps & Cloud Hosting**

![Docker](https://img.shields.io/badge/Docker-Multi--Service-2496ED?style=for-the-badge&logo=docker&logoColor=white)
![Netlify](https://img.shields.io/badge/Netlify-Frontend-00C7B7?style=for-the-badge&logo=netlify&logoColor=white)
![Render](https://img.shields.io/badge/Render-Backend_%26_ML-46E3B7?style=for-the-badge&logo=render&logoColor=0B132B)

<br/>

[Live Application](https://quickbite4clg.netlify.app) · [GitHub Repository](https://github.com/SatishReddy2804/QuickBite--College-Canteen-Smart-Ordering-System) · [Backend API](https://quickbite-college-canteen-smart-ordering.onrender.com) · [API Reference](#k-api-architecture) · [Local Setup](#m-installation-and-local-setup)

</div>

---

## B. Project Overview

**QuickBite – College Canteen Smart Ordering System** is a full-stack campus dining and operations platform built to replace manual, queue-heavy college canteen counters with a synchronized digital workflow.

The platform is architected around **two distinct, role-isolated portals** sharing a single Node.js/Express REST API, MongoDB database, Socket.IO real-time layer, and Python FastAPI ML microservice:

- **Customer Portal** — Enables students and campus members to register, browse live menus by category and dietary preference, customize cart items, schedule pickup slots or order ASAP, pay digitally via Razorpay or at the counter, track preparation stages in real time, present QR pickup tokens, and rate completed meals.
- **Owner Portal** — Equips canteen administrators and kitchen staff with an integrated command center: live order management, a touch-friendly Kitchen Display System (KDS), multi-factor queue prioritization, menu & availability toggles, ingredient inventory & recipe mapping, payment & refund reconciliation, sales CSV exports, audit logs, canteen operating schedules, and ML-backed demand forecasting.

---

## C. Problem Statement

Traditional college canteens face recurring operational bottlenecks during short lecture breaks and lunch peaks:

- **Long ordering queues** at the counter during 10–15 minute class intervals.
- **Unclear food availability**, causing students to wait in line only to discover an item is sold out.
- **Manual order communication**, leading to missed customizations, shouted token numbers, and counter congestion.
- **Lack of real-time order tracking**, forcing students to crowd around pickup counters.
- **Manual payment verification** and difficulty reconciling digital vs. cash counter orders.
- **Poor visibility into daily margins, ingredient stock, and food waste**, making batch preparation guesswork.
- **Disconnected customer and kitchen workflows** without synchronized status updates.

---

## D. Our Solution

| Traditional Canteen Problem | QuickBite Solution |
|---|---|
| Long ordering queues | Online ordering with **ASAP** or **15-minute scheduled pickup slots** and capacity caps |
| Unclear menu availability | **Live menu & sold-out toggles** broadcast instantaneously via Socket.IO |
| Manual order handling | Centralized **Owner Live Orders Center** + **3-view Kitchen Display System (KDS)** |
| Delayed order updates | **Room-scoped Socket.IO events** updating customer tracking pages in real time |
| Manual payment tracking | **Razorpay Checkout + HMAC verification + webhook reconciliation** + Pay-at-Counter option |
| FIFO queue bottlenecks | **Multi-factor Intelligent Queue Scheduler** with wait-time anti-starvation boosts |
| Difficult preparation planning | **Python FastAPI ML service** with 3-tier demand forecasting and AI Prep Planner |
| Disconnected customer & owner workflows | **Two role-isolated portals** synchronized over a unified API, database, and WebSocket layer |

---

## E. Key Features

| Group | Feature | Practical Benefit | Status |
|---|---|---|---|
| **Customer Portal** | Registration, Login & Refresh Tokens | Secure student accounts with dietary preferences and favorite items | Implemented |
| **Customer Portal** | Live Menu, Search & Dietary Filters | Filter by `VEG`, `NON_VEG`, `VEGAN`, category, meal period, and specials | Implemented |
| **Customer Portal** | Smart Cart & Customization Notes | Persistent cart with item discounts, 5% tax calculation, and prep notes | Implemented |
| **Customer Portal** | Real-Time Order Tracking & QR Token | Live status timeline, QR code handover token, cancel & per-item reviews | Implemented |
| **Owner Portal** | Executive Overview & Live Orders | Real-time KPIs, order status transitions (`PLACED` → `COMPLETED`), QR verification | Implemented |
| **Owner Portal** | Integrated Kitchen Display (KDS) | 3-tab KDS: Order Tickets, Aggregated Prep Batches, Pickup Handover | Implemented |
| **Owner Portal** | Intelligent Queue Scheduler | Dynamic priority scoring with wait-time anti-starvation and manual override | Implemented |
| **Owner Portal** | Menu, Categories & Live Sync | Create/edit/archive items, pricing, variable cost, and instant sold-out toggles | Implemented |
| **Owner Portal** | Inventory, Recipes & Waste Tracking | Recipe-based stock reservation/consumption, movement ledger, waste logging | Implemented |
| **Payments** | Razorpay + Webhook + Refunds | Server-side order creation, timing-safe HMAC verification, owner refunds | Implemented |
| **Payments** | Dev Payment Simulator | Non-production test payment flow gated behind `NODE_ENV !== 'production'` | Implemented (Dev Only) |
| **AI & ML** | Demand Forecasting & Prep Planner | 3-tier ML forecasting (`RandomForestRegressor` / Ridge fallback) + prep targets | Implemented |
| **AI & ML** | Personalized Recommendations & Queue ETA | Hybrid history/cold-start item scoring and deterministic kitchen ETA | Implemented |
| **Operations & Security** | Canteen Schedule & Audit Trail | Open/close controls, operating hours, immutable audit log for mutations | Implemented |

---

## F. Module-by-Module Explanation

### 1. Customer Portal
Students and faculty register with name, email, optional student ID, department, phone, and dietary preference (`VEG`, `NON_VEG`, `VEGAN`). On the **Landing Page**, customers browse categories, search items, view ratings and reviews in an item detail modal, toggle favorites, and see personalized recommendations alongside live canteen open/closed status.

From the **Cart Page**, customers choose **ASAP** or a **Scheduled Pickup Slot** (15-minute windows with live capacity status: `AVAILABLE`, `LIMITED`, `FULL`), attach an idempotency key to prevent duplicate orders, and select **Razorpay**, **Pay at Counter**, or (in local dev only) the **Dev Payment Simulator**. After ordering, **Order Tracking** displays a live Socket.IO status stepper, a `QBV2-...` QR code for counter handover, payment retry/cancellation controls, and post-completion per-item star reviews. **My Orders** provides full order history with one-click reorder.

### 2. Food Menu & Category Management
Owners manage categories (with `mealPeriod`: `BREAKFAST`, `LUNCH`, `SNACKS`, `EVENING`, `ALL_DAY`, and `sortOrder`) and menu items (price, `variableCost`, `prepTimeMinutes`, `dietary`, `allergens`, `discountPercent`, `isSpecialToday`, `isAvailable`, `isSoldOut`, and soft-delete `isArchived`). Every create, update, availability toggle, or archive action emits a public Socket.IO broadcast (`menu:item:created`, `menu:item:updated`, `menu:item:availability_changed`, `menu:item:deleted`) so open customer sessions update immediately without refreshing.

### 3. Cart & Order Management
Cart state persists in `localStorage` via `CartContext`, calculating item discounts and a server-enforced 5% dining tax. On order submission (`POST /api/v1/orders`), the backend:
1. Validates canteen operating status (blocking ASAP orders when closed, while optionally allowing scheduled slots).
2. Verifies idempotency keys to avoid duplicate orders on double-clicks or retries.
3. Reserves recipe ingredients atomically via `inventory.service.ts` and increments `PickupSlot.reservedCount` if scheduled.
4. Assigns an incremental daily token (`T-01`, `T-02`, ...), order number (`QB-YYYYMMDD-XXXX`), initial `kitchenPriorityScore`, and unique `qrCodeToken`.

Order lifecycle states: `PLACED` → `CONFIRMED` → `PREPARING` → `READY` → `COMPLETED` (or `CANCELLED`, which releases reserved inventory and pickup slot capacity).

### 4. Owner Portal
Accessible only to authenticated `OWNER` users via `ProtectedOwnerRoute`, the Owner Portal houses **14 integrated operational views** inside `OwnerLayout`:
- **Executive Overview** (`/owner/dashboard`) — Today's revenue, gross contribution, gross margin %, active kitchen queue, ready-at-counter count, low-stock count, and 7-day revenue trend.
- **Live Orders Center** (`/owner/orders`) — Searchable, filterable order table, slide-over detail drawer, stage progression buttons, and QR/token pickup verification modal.
- **Kitchen Display System (KDS)** (`/owner/kds`) — Touch-optimized view with three modes: **Order Tickets**, **Prep Batches** (aggregates identical items across active tickets), and **Pickup Handover**.
- **Intelligent Queue** (`/owner/queue`) — Ranks active kitchen tickets by priority score with wait-time anti-starvation boost (`waitMinutes * 2.5`, capped at 40) and owner override capability.
- **Menu Management** (`/owner/menu`), **Inventory & Recipes** (`/owner/inventory`), **AI Prep Planner** (`/owner/planner`), **Demand Forecasting** (`/owner/forecasting`), **Profit Intelligence** (`/owner/profitability`), **Food Waste Analytics** (`/owner/waste`), **Payment Ledger** (`/owner/payments`), **Sales Reports & CSV Export** (`/owner/sales-reports`), **Audit Trail** (`/owner/audit-logs`), and **Canteen Settings** (`/owner/settings`).

### 5. Real-Time Communication
Socket.IO (`4.8.1`) runs on the same HTTP server as Express (`backend/src/sockets/index.ts`):
- **Authentication**: Handshake verifies JWT (`socket.handshake.auth.token` or `Bearer` header). Unauthenticated guests may connect only for public menu and canteen status updates.
- **Room Scoping**: Owners automatically join `room:owner` and `room:kitchen`; authenticated customers join `room:customer_<userId>`. Subscribing to `join:order` verifies order ownership or `OWNER` role before joining `room:order_<orderId>`.
- **Events**: Public (`menu:item:*`, `pickup:slot_updated`, `canteen:status_changed`), Scoped (`order:created`, `order:status_updated`, `payment:updated`), Owner-only (`inventory:low_stock`).
- **Reconnection**: Frontend `SocketContext` configures `reconnectionAttempts: 10` and `reconnectionDelay: 2000`.

### 6. Payment Integration
QuickBite integrates the official **Razorpay Node.js SDK (`razorpay ^2.9.8`)** alongside the browser **Razorpay Checkout SDK** (`checkout.razorpay.com/v1/checkout.js`):
- **Server-Side Order Creation** (`POST /api/v1/payments/create-order`): Converts `totalAmount` to paise on the server, validates INR currency, prevents duplicate `Payment` records per order, and returns the Razorpay `order_id` and public `keyId`.
- **Signature Verification** (`POST /api/v1/payments/verify`): Verifies `HMAC-SHA256(gatewayOrderId + "|" + gatewayPaymentId, RAZORPAY_KEY_SECRET)` using `crypto.timingSafeEqual`, updates both `Payment` (`SUCCESS` / `VERIFIED`) and `Order` (`PAID` / `CONFIRMED`), and triggers inventory consumption.
- **Webhook Handling** (`POST /api/v1/payments/webhook`): Mounted **before** `express.json()` using `express.raw({ type: 'application/json' })` to verify `X-Razorpay-Signature` against `RAZORPAY_WEBHOOK_SECRET`, with idempotent `WebhookEvent` deduplication.
- **Pay at Counter & Refunds**: Supports `PAY_AT_COUNTER` orders and owner-initiated Razorpay refunds (`POST /api/v1/payments/:id/refund`).
- **Dev Simulator**: `POST /api/v1/payments/simulate-success` is strictly blocked in production (`config.validateProductionConfig()` refuses startup if `ENABLE_DEV_PAYMENT_SIMULATOR=true` when `NODE_ENV=production`).

### 7. AI & Smart Canteen Intelligence
An independent **Python FastAPI microservice (`ml-service/`)** communicates with the Node.js backend over HTTP (`ML_SERVICE_URL`):
- **Demand Forecasting (`POST /forecast`)**: Uses a **3-tier data sufficiency model**:
  - `< 10` observations → `INSUFFICIENT_DATA` (returns historical mean without fabricated confidence).
  - `10–49` observations → `BASELINE_HEURISTIC` (moving average + day-of-week/meal-period signals).
  - `≥ 50` observations → `TRAINED_MODEL` (`RandomForestRegressor` from `scikit-learn`, with a pure NumPy Ridge Regression fallback on platforms where SciPy C-extensions are restricted), reporting chronological holdout **MAE**, **RMSE**, and **MAPE**.
- **Personalized Recommendations (`POST /recommendations`)**: Combines user purchase frequency, category affinity, dietary filter matching, and trending popularity (cold-start fallback for guests/new users).
- **Queue Time Prediction (`POST /queue-predict`)**: Deterministic queueing estimate factoring active kitchen tickets, item prep times, and `kitchenCapacity`.

### 8. Canteen Operations Management
- **Canteen Operating Settings** (`CanteenSettings` singleton): Persistent manual open/close toggle, scheduled daily hours (`openTime`, `closeTime` evaluated in `CAMPUS_TIMEZONE`), closure banner message, `allowScheduledWhenClosed`, and active `kitchenCapacity` (1–20 workstations).
- **Audit Trail** (`AuditLog` collection): Append-only log recording actor ID/role, action (`AUTH_REGISTER`, `AUTH_LOGIN`, `ORDER_CREATE`, `PAYMENT_VERIFY`, `MENU_UPDATE`, `INVENTORY_RESTOCK`, `QUEUE_OVERRIDE`, etc.), entity, details JSON, and IP address.

### 9. Authentication & Authorization
- **Dual-Token JWT**: Short-lived access tokens (`JWT_ACCESS_SECRET`) + hashed refresh tokens (`RefreshToken` collection, `SHA-256` token hash) with automatic rotation in the frontend `apiFetch` interceptor.
- **Password Security**: `bcryptjs` (`2.4.3`) hashing and Zod strong-password validation (min 8 chars, uppercase, lowercase, digit).
- **RBAC Middleware**: `authenticate`, `optionalAuth`, and `requireRole('OWNER')` guard protected routes; public registration always assigns `CUSTOMER` role.

---

## G. Technology Stack

> All versions below are verified directly from `frontend/package.json`, `backend/package.json`, `ml-service/requirements.txt`, `Dockerfile`s, and `docker-compose.yml`.

| Category | Technology | Verified Version | Purpose |
|---|---|---|---|
| **Frontend** | React | `18.3.1` | Component-based Customer & Owner Portals |
| **Frontend** | TypeScript | `5.7.3` | Static type safety across UI and API models |
| **Build Tool** | Vite | `6.0.7` | Fast HMR dev server and production bundler |
| **Styling** | Tailwind CSS | `3.4.17` | Utility-first responsive design system |
| **Routing** | React Router DOM | `7.1.3` | Client-side routing and protected owner routes |
| **Charts & UI** | Recharts / Lucide React | `2.15.0` / `0.473.0` | Analytics charts and iconography |
| **QR Codes** | qrcode.react | `4.2.0` | Customer pickup verification QR rendering |
| **Backend** | Node.js | `20` (Alpine Docker) | JavaScript runtime for Express API |
| **Backend** | Express.js | `4.21.2` | REST API routing and middleware |
| **Validation** | Zod | `3.24.1` | Request payload schema validation |
| **Security** | Helmet / CORS / Rate Limit | `8.0.0` / `2.8.5` / `7.5.0` | HTTP headers, strict origin allowlist, throttling |
| **Auth** | jsonwebtoken / bcryptjs | `9.0.2` / `2.4.3` | Access/refresh JWTs and password hashing |
| **Database** | MongoDB | `7.0` / Atlas | Primary document database |
| **ODM** | Mongoose | `8.9.5` | Schema modeling, indexing, and queries |
| **Real-Time** | Socket.IO / Client | `4.8.1` | Bidirectional WebSocket synchronization |
| **Payments** | Razorpay Node SDK | `2.9.8` | Order creation, HMAC verification, webhooks, refunds |
| **AI / ML** | Python / FastAPI / Uvicorn | `3.11` / `>=0.115.0` / `>=0.32.0` | ML inference microservice |
| **ML Libraries** | scikit-learn / NumPy / pandas | `>=1.5.0` / `>=1.26.0` / `>=2.2.0` | Demand forecasting, recommendations, queue ETA |
| **Testing** | Vitest / Pytest | `3.0.4` / `>=8.3.0` | Backend and ML service test suites |
| **Containerization** | Docker / Docker Compose | Multi-stage / `3.9` | Containerized backend, ML service, and MongoDB |

---

## H. System Architecture

```mermaid
flowchart TD
    U["Users (Students & Canteen Owner)"] --> FE["React + Vite Frontend<br/>Hosted on Netlify"]
    FE --> CP["Customer Portal<br/>Menu · Cart · Tracking · Reviews"]
    FE --> OP["Owner Portal<br/>Orders · KDS · Queue · Analytics"]

    CP -->|"REST API + JWT"| API["Express.js REST API<br/>Hosted on Render"]
    OP -->|"REST API + JWT"| API

    CP <-->|"WebSockets"| RT["Socket.IO Server<br/>JWT & Room Scoped"]
    OP <-->|"WebSockets"| RT

    API --> AUTH["Auth & RBAC Middleware<br/>JWT · Zod · Helmet · Rate Limit"]
    API --> DB[("MongoDB Atlas<br/>Mongoose ODM")]
    API --> PAY["Razorpay Gateway<br/>SDK · HMAC · Webhooks"]
    API --> ML["Python FastAPI ML Service<br/>Forecast · Recommend · Queue ETA"]
```

---

## I. Application Workflow

```mermaid
flowchart TD
    A["Open QuickBite"] --> B["Register or Sign In"]
    B -->|"Customer Role"| C["Customer Portal"]
    B -->|"Owner Role"| D["Owner Portal"]

    C --> E["Browse Menu & Filters"]
    E --> F["Add Items to Cart"]
    F --> G["Select ASAP or Pickup Slot"]
    G --> H["Place Order & Pay<br/>Razorpay or Counter"]
    H --> I["Live Socket.IO Tracking<br/>& QR Pickup Token"]
    I --> J["Collect Order & Submit Review"]

    D --> K["Executive Dashboard<br/>& Canteen Settings"]
    K --> L["Manage Menu, Stock<br/>& Prep Planner"]
    K --> M["Live Orders & KDS<br/>Priority Queue"]
    M --> N["Advance Status<br/>CONFIRMED → PREPARING → READY"]
    N --> I
    N --> O["Verify QR & Complete Handover"]
```

---

## J. Database Architecture

QuickBite uses **16 Mongoose models** backed by MongoDB. Relationships use `ObjectId` references (`ref`), while order line items (`items[]`), status history (`statusHistory[]`), and recipe ingredients (`ingredients[]`) are embedded for point-in-time snapshot integrity.

```mermaid
erDiagram
    USER ||--o{ ORDER : "places"
    USER ||--o{ REFRESH_TOKEN : "owns"
    USER ||--o{ REVIEW : "writes"
    USER ||--o{ AUDIT_LOG : "triggers"
    CATEGORY ||--o{ MENU_ITEM : "classifies"
    MENU_ITEM ||--o| RECIPE : "defined_by"
    MENU_ITEM ||--o{ REVIEW : "receives"
    INVENTORY ||--o{ INVENTORY_MOVEMENT : "tracks"
    ORDER ||--o| PAYMENT : "settled_by"
    ORDER }o--o| PICKUP_SLOT : "reserves"
```

### Core Collections Summary

| Collection (`Model`) | Key Fields & Embedded Data | Notable Indexes |
|---|---|---|
| `User` | `name`, `email`, `passwordHash`, `role` (`CUSTOMER`/`OWNER`), `studentId`, `dietaryPreferences`, `favoriteMenuItems[]` | `email` (unique), `role` |
| `Category` | `name`, `slug`, `icon`, `sortOrder`, `mealPeriod`, `isActive` | `slug` (unique) |
| `MenuItem` | `name`, `category` (ref), `price`, `variableCost`, `prepTimeMinutes`, `dietary`, `isSoldOut`, `isArchived` | Compound `{ category, isAvailable, isSoldOut, isArchived }` |
| `Order` | `orderNumber`, `token`, `customer` (embedded), `items[]` (embedded snapshots), `status`, `paymentStatus`, `qrCodeToken`, `statusHistory[]` | `orderNumber` (unique), `token`, `customer.userId` |
| `Payment` | `orderId` (ref), `gateway`, `gatewayOrderId`, `gatewayPaymentId`, `amountPaise`, `status`, `reconciliationStatus`, `refundId` | `orderId` (unique), `gatewayOrderId`, `gatewayPaymentId` |
| `PickupSlot` | `date`, `startTime`, `endTime`, `windowLabel`, `maxCapacity`, `reservedCount`, `status` | Compound `{ date, startTime }` (unique) |
| `Inventory` & `Recipe` | Raw stock (`availableQty`, `reservedQty`, `reorderThreshold`) and per-item ingredient requirements | `Inventory.name` (unique), `Recipe.menuItemId` (unique) |
| `InventoryMovement` & `WasteRecord` | Stock ledger (`RESTOCK`, `RESERVE`, `CONSUME`, `RELEASE`, `WASTE`) and end-of-day waste logs | `ingredientId`, `orderId`, `WasteRecord.date` |
| `CanteenSettings` | Singleton (`key: 'DEFAULT'`) for `isOpen`, `openTime`, `closeTime`, `kitchenCapacity`, `closureMessage` | `key` (unique) |
| `RefreshToken`, `WebhookEvent`, `AuditLog` | Hashed refresh tokens, idempotent Razorpay webhook IDs, immutable mutation audit trail | `tokenHash` (unique), `eventId` (unique), `AuditLog.action` |
| `PreparationSuggestion` & `Review` | Daily ML prep recommendations with owner approval status and 1–5 star item reviews | `{ date, mealPeriod }`, `{ customerId, menuItemId }` |

> See [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md) for detailed field specifications.

---

## K. API Architecture

> All API routes below are mounted under `/api/v1` in `backend/src/app.ts` (except `/health` at root) and verified directly from `backend/src/modules/*/*.routes.ts`. No formal OpenAPI spec is present.

| Module | Method | Endpoint | Auth / Role | Purpose |
|---|---|---|---|---|
| **Health** | `GET` | `/health` | Public | Reports service, MongoDB connectivity (`503` if down), Razorpay status |
| **Auth** | `POST` | `/api/v1/auth/register` | Public (Rate-limited) | Register new `CUSTOMER` account |
| **Auth** | `POST` | `/api/v1/auth/login` | Public (Rate-limited) | Authenticate & issue access + refresh JWTs |
| **Auth** | `POST` | `/api/v1/auth/refresh` | Public | Rotate refresh token and issue new access token |
| **Auth** | `GET` | `/api/v1/auth/me` | Authenticated | Fetch current user profile |
| **Auth** | `POST` | `/api/v1/auth/logout` | Optional Auth | Revoke refresh token |
| **Auth** | `GET` / `POST` | `/api/v1/auth/favorites` · `/favorites/:menuItemId` | Authenticated | List or toggle favorite menu items |
| **Menu** | `GET` | `/api/v1/menu` · `/categories` · `/:id` | Public | Browse menu items, active categories, and item details |
| **Menu** | `POST` / `PUT` / `PATCH` / `DELETE` | `/api/v1/menu` · `/:id` · `/:id/availability` · `/categories` | `OWNER` | Create, update, toggle availability/sold-out, archive items, add category |
| **Orders** | `POST` / `GET` | `/api/v1/orders` · `/my` | Authenticated | Place order (with idempotency key) & view customer order history |
| **Orders** | `GET` / `POST` | `/api/v1/orders/:id` · `/:id/cancel` | Order Owner / `OWNER` | View order details or cancel eligible order |
| **Orders** | `GET` / `PATCH` / `POST` | `/api/v1/orders/owner/all` · `/:id/status` · `/verify-pickup` | `OWNER` | Manage all orders, advance status, verify QR/token handover |
| **Payments** | `POST` | `/api/v1/payments/create-order` · `/verify` · `/mark-failed` · `/pay-at-counter` | Authenticated | Create Razorpay order, HMAC verify, mark failure, or select counter pay |
| **Payments** | `POST` | `/api/v1/payments/simulate-success` | Authenticated (Dev Only) | Simulate payment success (disabled in production) |
| **Payments** | `POST` | `/api/v1/payments/webhook` | Razorpay HMAC | Raw-body webhook handler for payment/refund events |
| **Payments** | `GET` / `POST` | `/api/v1/payments/summary` · `/owner/list` · `/:id/refund` | `OWNER` | Payment ledger, KPIs, and refund initiation |
| **Pickup** | `GET` | `/api/v1/pickup/slots` | Public | Retrieve pickup time slots and capacity for a date |
| **Kitchen** | `GET` / `PATCH` | `/api/v1/kitchen/kds` · `/queue` · `/queue/:orderId/override` | `OWNER` | KDS 3-view feed, intelligent queue, manual priority override |
| **Inventory** | `GET` / `POST` / `PUT` | `/api/v1/inventory` · `/movements` · `/reorder-suggestions` | `OWNER` | Manage raw stock, audit movements, reorder alerts |
| **Inventory** | `GET` / `POST` | `/api/v1/inventory/recipes` · `/waste` | `OWNER` | Recipe ingredient mappings and food waste incident logs |
| **Analytics** | `GET` | `/api/v1/analytics/recommendations` | Optional Auth | Personalized or cold-start menu recommendations |
| **Analytics** | `GET` / `POST` | `/api/v1/analytics/overview` · `/planner` · `/planner/action` · `/forecasting` · `/profitability` · `/reports/sales` · `/audit-logs` | `OWNER` | KPIs, AI prep planner, ML forecasts, margins, CSV sales report, audit logs |
| **Settings** | `GET` / `PUT` | `/api/v1/settings/canteen` | Public (`GET`) / `OWNER` (`PUT`) | View or update canteen open/close status, schedule, and capacity |
| **Reviews** | `GET` / `POST` | `/api/v1/reviews/summary` · `/menu/:menuItemId` · `/` | Public (`GET`) / Auth (`POST`) | View item ratings/reviews or submit review for completed order |

**ML Microservice (`ml-service/`)**: `GET /health`, `POST /forecast`, `POST /recommendations`, `POST /queue-predict`.

---

## L. Project Structure

```text
QuickBite/
├── frontend/
│   ├── src/
│   │   ├── components/layout/    # Navbar, Footer
│   │   ├── contexts/             # AuthContext, CartContext, SocketContext
│   │   ├── pages/
│   │   │   ├── auth/             # LoginPage, RegisterPage
│   │   │   ├── customer/         # LandingPage, CartPage, OrderTrackingPage, MyOrdersPage
│   │   │   └── owner/            # OwnerLayout + 14 Owner Portal modules
│   │   ├── services/             # api.ts (refresh interceptor), razorpay.ts
│   │   ├── types/                # Shared TypeScript interfaces
│   │   └── App.tsx               # Customer & Protected Owner routes
│   ├── package.json
│   ├── tailwind.config.js
│   └── vite.config.ts
├── backend/
│   ├── src/
│   │   ├── __tests__/            # Vitest unit/architecture tests
│   │   ├── config/               # Env parsing & validateProductionConfig()
│   │   ├── middleware/           # auth.ts (JWT/RBAC), errorHandler.ts
│   │   ├── models/               # 16 Mongoose schemas
│   │   ├── modules/              # auth, menu, orders, payments, pickup, kitchen,
│   │   │                         # inventory, analytics, settings, reviews
│   │   ├── scripts/              # bootstrapOwner.ts, seedProductionSafe.ts
│   │   ├── services/             # audit.ts, inventory.service.ts, time.service.ts
│   │   ├── sockets/              # Socket.IO server, JWT auth, room broadcasts
│   │   ├── utils/                # Pino logger
│   │   ├── app.ts                # Express app factory
│   │   ├── server.ts             # Startup, MongoDB connection, graceful shutdown
│   │   └── seed.ts               # Local demo seeder (--confirm-reset required)
│   ├── Dockerfile
│   └── package.json
├── ml-service/
│   ├── main.py                   # FastAPI app & ML endpoints
│   ├── models.py                 # Pydantic request/response schemas
│   ├── requirements.txt
│   ├── test_main.py              # Pytest suite
│   └── Dockerfile
├── docker-compose.yml            # MongoDB 7.0 + ML Service + Backend
├── netlify.toml                  # Frontend build & SPA redirect rules
├── render.yaml                   # Render blueprint for Backend & ML Service
├── .env.example                  # Environment variable template
└── README.md
```

---

## M. Installation and Local Setup

### Prerequisites
- **Git**
- **Node.js** v20+ and **npm**
- **Python** 3.11+ and **pip**
- **MongoDB Atlas** account, local MongoDB (`mongod`), or Docker (or `USE_MEMORY_DB=true` in `backend/.env` for local development)

### 1. Clone the Repository

```bash
git clone https://github.com/SatishReddy2804/QuickBite--College-Canteen-Smart-Ordering-System.git
cd QuickBite--College-Canteen-Smart-Ordering-System
```

### 2. Backend Setup

```bash
cd backend
npm install
```

Create `backend/.env` using placeholders from `.env.example` (never commit `.env`), then:

```bash
# Development server (hot reload)
npm run dev

# Build TypeScript & run production bundle
npm run build
npm start

# Optional: seed local demo data (refuses to run in production)
npm run seed:demo

# Safe additive production bootstrap
npm run bootstrap:owner
npm run seed:production-safe

# Run tests
npm test
```

### 3. ML Service Setup

```bash
cd ml-service
pip install -r requirements.txt

# Start FastAPI server on port 8000
uvicorn main:app --host 0.0.0.0 --port 8000 --reload

# Run ML tests
pytest test_main.py -v
```

### 4. Frontend Setup

```bash
cd frontend
npm install

# Start Vite development server (port 5173)
npm run dev

# Type-check and build production assets
npm run build
```

### 5. Docker Setup

`docker-compose.yml` orchestrates `mongodb` (`mongo:7.0` on `27017`), `ml-service` (port `8000`), and `backend` (port `5000`) with health checks:

```bash
docker-compose up --build
```

---

## N. Production Deployment

```mermaid
flowchart TD
    DEV["GitHub Repository"] -->|"Auto-Deploy"| NET["Netlify<br/>Frontend Build & CDN"]
    DEV -->|"Docker Blueprint"| RENDER_BE["Render Web Service<br/>Express API + Socket.IO"]
    DEV -->|"Docker Blueprint"| RENDER_ML["Render Web Service<br/>FastAPI ML Service"]

    USER["Students & Canteen Owner"] -->|"HTTPS"| NET
    NET -->|"API & WebSockets"| RENDER_BE
    RENDER_BE -->|"Mongoose"| DB[("MongoDB Atlas")]
    RENDER_BE -->|"HTTP Inference"| RENDER_ML
    RENDER_BE -->|"SDK & Webhooks"| PAY["Razorpay Gateway"]
```

| Component | Platform | Responsibility |
|---|---|---|
| **Frontend** | **Netlify** (`https://quickbite4clg.netlify.app`) | Hosts Vite production bundle (`npm ci && npm run build`, publish `dist`) with SPA redirects (`netlify.toml`) |
| **Backend & Socket.IO** | **Render** (`https://quickbite-college-canteen-smart-ordering.onrender.com`) | Hosts Dockerized Node.js 20 Express REST API & Socket.IO server (`node dist/server.js`, health check `/health`) |
| **ML Service** | **Render** (`render.yaml`) | Hosts Dockerized Python 3.11 FastAPI service (`uvicorn main:app`, health check `/health`) |
| **Database** | **MongoDB Atlas** | Managed persistent database for all 16 collections |
| **Payments** | **Razorpay** | Payment gateway checkout, HMAC verification, webhooks, and refunds |
| **Source Control** | **GitHub** | Version control and deployment triggers |

> **Deployment Security Note:** Frontend variables (`VITE_*`) are bundled into client JavaScript and are public. All secrets (`MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`) must live exclusively in Render environment variables.

---

## O. Environment Variables

> Values are omitted intentionally. See `.env.example` for placeholder formats.

### Frontend (`frontend/.env`)

| Variable | Purpose | Sensitive? | Required? |
|---|---|---|---|
| `VITE_API_URL` | Backend REST API base URL (`/api/v1`) | No | Yes |
| `VITE_SOCKET_URL` | Socket.IO server base URL | No | Yes |
| `VITE_RAZORPAY_KEY_ID` | Public Razorpay key ID for Checkout SDK | No | Required for Razorpay |
| `VITE_APP_NAME` | Application display name | No | Optional |
| `VITE_ENABLE_DEV_PAYMENT_SIMULATOR` | Shows dev simulator option in non-prod UI | No | Optional (Dev only) |

### Backend (`backend/.env`)

| Variable | Purpose | Sensitive? | Required? |
|---|---|---|---|
| `NODE_ENV` | `development` or `production` | No | Yes |
| `PORT` | HTTP server port (default `5000`) | No | Optional |
| `MONGODB_URI` | MongoDB Atlas / local connection string | **Yes** | Yes (in production) |
| `USE_MEMORY_DB` | Starts `mongodb-memory-server` when `true` in dev | No | Optional (Dev only) |
| `JWT_ACCESS_SECRET` | Access token signing secret (≥ 32 chars in prod) | **Yes** | Yes |
| `JWT_REFRESH_SECRET` | Refresh token signing secret (≥ 32 chars in prod) | **Yes** | Yes |
| `JWT_ACCESS_EXPIRY` / `JWT_REFRESH_EXPIRY` | Token TTLs (defaults `15m` / `7d`) | No | Optional |
| `CORS_ORIGIN` | Comma-separated allowed origins (no `*` in prod) | No | Yes (in production) |
| `SOCKET_CORS_ORIGIN` | Optional Socket.IO origin allowlist | No | Optional |
| `ML_SERVICE_URL` | Base URL for Python FastAPI ML service | No | Optional |
| `RAZORPAY_KEY_ID` | Razorpay API Key ID | Config Secret | Required unless counter-only |
| `RAZORPAY_KEY_SECRET` | Razorpay API Secret for HMAC & refunds | **Yes** | Required unless counter-only |
| `RAZORPAY_WEBHOOK_SECRET` | Secret for verifying Razorpay webhooks | **Yes** | Required for webhooks |
| `ALLOW_COUNTER_ONLY_PAYMENTS` | Allows prod startup without Razorpay keys (`true`) | No | Optional |
| `ENABLE_DEV_PAYMENT_SIMULATOR` | Enables test simulator (`false`/omitted in prod) | No | Optional (Dev only) |
| `OWNER_INIT_EMAIL` / `OWNER_INIT_PASSWORD` / `OWNER_INIT_NAME` | Initial owner bootstrap credentials | **Yes** | For `bootstrap:owner` |
| `CAMPUS_TIMEZONE` | IANA timezone for slots & schedule (`Asia/Kolkata`) | No | Optional |

### ML Service (`ml-service/.env`)

| Variable | Purpose | Sensitive? | Required? |
|---|---|---|---|
| `PORT` | Uvicorn port (default `8000`) | No | Optional |
| `PYTHON_ENV` | `development` or `production` | No | Optional |
| `CORS_ORIGINS` | Allowed origins for FastAPI CORS middleware | No | Optional |

---

## P. Testing and Quality Assurance

### Test Files Present
- **Backend**: `backend/src/__tests__/core.test.ts` (Vitest `3.0.4`) — tests Express app initialization, 5% dining GST tax invariant, and queue starvation-boost calculation.
- **ML Service**: `ml-service/test_main.py` (Pytest `>=8.3.0`, FastAPI `TestClient`) — tests `/health`, 3-tier `/forecast` (`INSUFFICIENT_DATA`, `BASELINE_HEURISTIC`, `TRAINED_MODEL`), `/recommendations` (cold-start & personalized), and `/queue-predict`.
- **Frontend**: No automated unit test runner configured in `frontend/package.json`; validated via TypeScript (`tsc`) and Vite production build (`npm run build`).

### Verification Results Observed in Repository Inspection
- **Backend Vitest** (`npm run test`): **3 passed** (1 test file: `core.test.ts`).
- **ML Service Pytest** (`python -m pytest test_main.py -v`): **5 passed** (all 5 test cases in `test_main.py`).
- **Frontend Build** (`npm run build` — `tsc && vite build`): **Passed** (0 TypeScript errors, 2066 modules bundled).
- **Not Executed**: Live end-to-end browser/Socket.IO integration tests against a live MongoDB Atlas + Razorpay sandbox.

---

## Q. Documentation and Project Reports

| Document | Description |
|---|---|
| [SYSTEM_ARCHITECTURE.md](./SYSTEM_ARCHITECTURE.md) | High-level system architecture and service communication |
| [API_DOCUMENTATION.md](./API_DOCUMENTATION.md) | Detailed REST API endpoint reference |
| [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md) | MongoDB collection schemas and data relationships |
| [DEPLOYMENT_GUIDE.md](./DEPLOYMENT_GUIDE.md) | Production deployment guide for Netlify, Render, and Docker |
| [ML_MODEL_REPORT.md](./ML_MODEL_REPORT.md) | Machine learning pipeline, tiers, and validation metrics |
| [TESTING_REPORT.md](./TESTING_REPORT.md) | Testing scope and verification report |
| [SECURITY_CHECKLIST.md](./SECURITY_CHECKLIST.md) | Application security checklist |
| [SECURITY_REMEDIATION_REPORT.md](./SECURITY_REMEDIATION_REPORT.md) | Security audit and remediation summary |
| [PROJECT_AUDIT.md](./PROJECT_AUDIT.md) | Initial codebase audit findings |
| [PROJECT_COMPLETION_AUDIT.md](./PROJECT_COMPLETION_AUDIT.md) | Feature completion audit across modules |
| [MISSING_MODULES_REPORT.md](./MISSING_MODULES_REPORT.md) | Audit of missing or partial modules |
| [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md) | Phased engineering implementation plan |
| [IMPLEMENTATION_TRACKER.md](./IMPLEMENTATION_TRACKER.md) | Module implementation tracking |

---

## R. Repository Activity Highlights

Recent commits verified from repository Git history:
- `d63e53d` — Modified credentials
- `ba376b5` — Fix fail to fetch
- `d2f4e66` — fix deployment bugs
- `8fb9d09` — Login fix
- `3d6d7ac` — Modified read me
- `6a355d6` — Quick Bite
- `72296b8` — Initial commit

---

## S. Security

- **Authentication**: JWT access/refresh token pair (`jsonwebtoken`), `SHA-256` hashed refresh tokens stored in MongoDB, `bcryptjs` password hashing, and auth endpoint rate limiting (25 requests per 15 minutes).
- **Authorization**: Strict RBAC via `authenticate` and `requireRole('OWNER')` middleware; public `/auth/register` never grants `OWNER` privileges.
- **API & Input Safety**: `helmet` security headers, strict non-wildcard `cors` allowlist when credentials are enabled, global rate limiting (`500` req / 15 min), Zod request validation, and centralized error handling.
- **Payment Security**: Server-side paise calculation, `crypto.timingSafeEqual` HMAC-SHA256 verification for Razorpay payments and raw-body webhooks, idempotent `WebhookEvent` deduplication, and `validateProductionConfig()` refusing startup if weak secrets or `ENABLE_DEV_PAYMENT_SIMULATOR=true` are detected in production.
- **Real-Time Security**: Socket.IO verifies JWTs during handshake and validates order ownership or `OWNER` role before admitting clients to `room:order_<id>`.

> **Security Notice:** Never commit `.env` files, MongoDB credentials, JWT secrets, Razorpay secrets, private API credentials, or other sensitive configuration to version control. Store all production secrets in Render environment variables or your secure deployment platform's secret manager.

---

## T. Future Enhancements (Planned)

- **Multi-Canteen & Multi-Vendor Support**: Isolate menus, kitchens, and settings per campus food court outlet.
- **Camera-Based QR Scanner in Owner Portal**: Direct webcam/mobile QR scanning inside the Live Orders handover modal.
- **Automated Frontend E2E & Component Test Suite**: Playwright/Vitest UI tests covering checkout, Razorpay callbacks, and KDS synchronization.
- **Push / SMS / Email Notifications**: Out-of-band alerts when an order transitions to `READY`.
- **Automated Model Retraining Pipeline**: Scheduled retraining jobs persisting trained `joblib` artifacts across Render restarts.

---

## U. Contributing

Contributions, bug reports, UI/UX improvements, and documentation updates are welcome:

1. Fork the repository.
2. Create a feature branch (`git checkout -b feature/your-feature`).
3. Make your changes and run relevant checks (`npm test`, `npm run build`, `pytest`).
4. Commit your changes with clear messages.
5. Open a Pull Request describing the change and verification performed.

---

## V. License

No `LICENSE` file is currently provided in this repository. All rights remain with the repository owner unless a license is added.

---

<div align="center">

### QuickBite – College Canteen Smart Ordering System

*Smart Ordering. Faster Service. Better Campus Dining.*

[Live Application](https://quickbite4clg.netlify.app) · [GitHub Repository](https://github.com/SatishReddy2804/QuickBite--College-Canteen-Smart-Ordering-System)

Built with care for modern campus dining.

</div>
