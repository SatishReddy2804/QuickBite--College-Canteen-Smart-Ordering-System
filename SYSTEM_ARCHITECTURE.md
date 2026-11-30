# QUICKBITE — SYSTEM ARCHITECTURE SPECIFICATION
**Version:** 1.0.0 Commercial Food-Tech Standard  
**Document Classification:** Technical Architecture & Design Document

---

## 1. High-Level Architecture Diagram

```mermaid
flowchart TB
    subgraph Clients["Client Layer (Netlify Hosted)"]
        CP["Customer Portal\n(React + Vite + TypeScript)"]
        OP["Owner Portal\n(React + Vite + TypeScript)"]
    end

    subgraph Gateway["API & Real-time Layer (Render Hosted)"]
        Express["Express.js REST Gateway\n(Port 5000 /api/v1)"]
        SocketServer["Socket.IO Real-time Engine\n(Rooms: role-based & order:id)"]
    end

    subgraph Services["Core Application Services (Node.js)"]
        AuthSvc["Auth & RBAC Service\n(JWT, Argon2/Bcrypt)"]
        OrderSvc["Order & Checkout Service\n(Atomic Reservations)"]
        MenuSvc["Menu & Catalog Sync Service\n(Broadcast on Commit)"]
        KitchenSvc["Kitchen & Intelligent Queue Service\n(Priority Scheduling & Batching)"]
        InvSvc["Inventory & Recipe Service\n(Stock Deduction & Waste Tracking)"]
        PaySvc["Payment Service\n(Razorpay & Dev Simulator)"]
        AnalyticsSvc["Profit & Operations Intelligence"]
    end

    subgraph MLEngine["Intelligence Service (Render Hosted Python FastAPI)"]
        FastAPI["FastAPI ML Service\n(Port 8000)"]
        ForecastModel["Demand Forecasting Engine\n(Moving Avg / Random Forest)"]
        RecModel["Smart Picks Recommendation\n(Content + Collaborative Heuristics)"]
        QueueModel["Queue ETA Regressor\n(Kitchen Workload & Item Complexity)"]
    end

    subgraph DataLayer["Persistence Layer"]
        MongoDB[("MongoDB Atlas Database\n17 Structured Collections")]
    end

    CP -- "HTTPS REST + WSS" --> Express
    OP -- "HTTPS REST + WSS" --> Express
    Express <--> SocketServer
    Express --> AuthSvc
    Express --> OrderSvc
    Express --> MenuSvc
    Express --> KitchenSvc
    Express --> InvSvc
    Express --> PaySvc
    Express --> AnalyticsSvc

    OrderSvc <--> MongoDB
    MenuSvc <--> MongoDB
    InvSvc <--> MongoDB
    AuthSvc <--> MongoDB
    AnalyticsSvc <--> MongoDB

    OrderSvc -- "Inference Requests" --> FastAPI
    AnalyticsSvc -- "Batch Inference" --> FastAPI
    FastAPI --> ForecastModel
    FastAPI --> RecModel
    FastAPI --> QueueModel
```

---

## 2. Portal Separation & RBAC

The platform strictly isolates two portal experiences backed by a single authoritative database:

| Dimension | Portal 1: Customer Portal | Portal 2: Owner Portal |
|---|---|---|
| **Audience** | College students, faculty, staff | Canteen owner, kitchen managers, cashiers |
| **Auth Requirement** | Self-registration, secure JWT token | Pre-bootstrapped authorized owner credentials |
| **Primary Goal** | Frictionless browsing, Smart Picks, fast ordering, ETA tracking | Comprehensive business management, real-time KDS, stock & forecasting |
| **Route Prefix** | `/`, `/menu`, `/cart`, `/checkout`, `/orders/:id`, `/profile` | `/owner/dashboard`, `/owner/orders`, `/owner/kds`, `/owner/menu`, etc. |
| **Data Scope** | User-isolated (orders, reviews, favorites, cart) | Global store scope (all orders, inventory, financials, recipes) |

---

## 3. Real-Time Event Communication

Socket.IO is configured with authenticated handshakes and role-specific channels:
- `room:owner`: Receives `order:created`, `payment:updated`, `inventory:low_stock`, `pickup:capacity_alert`.
- `room:kitchen`: Receives real-time preparation updates, queue schedule changes, batch tickets.
- `room:customer_{userId}`: Receives personalized alerts, order confirmations, ETA changes.
- `room:order_{orderId}`: Receives lifecycle transitions (`CONFIRMED`, `PREPARING`, `READY`, `COMPLETED`).
- `broadcast:global`: Receives instant menu changes (`menu:item:created`, `menu:item:updated`, `menu:item:availability_changed`).

---

## 4. Resilient Service Communication (Node.js <-> FastAPI)

The Node.js backend communicates with the Python ML microservice via internal HTTP REST calls.
- If the ML service is unreachable, cold-starting, or undergoing redeployment, Node.js gracefully falls back to deterministic mathematical heuristics (e.g. 7-day weighted moving average for demand forecasting, item category matching for recommendations, linear workload estimation for queue times).
- The frontend receives an explicit indicator `engine: "heuristic_fallback" | "ml_model"` with transparent confidence levels, ensuring 100% platform availability without false claims.
