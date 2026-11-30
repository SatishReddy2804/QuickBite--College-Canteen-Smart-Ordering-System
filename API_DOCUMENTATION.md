# QUICKBITE — REST API & SOCKET.IO DOCUMENTATION
**Base URL:** `/api/v1`  
**Authentication Scheme:** Bearer JWT (`Authorization: Bearer <token>`)

---

## 1. Authentication Endpoints (`/api/v1/auth`)

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/auth/register` | Public | Customer registration with validation |
| `POST` | `/auth/login` | Public | Login for both Customer and Owner (returns JWT token and profile) |
| `GET` | `/auth/me` | Authenticated | Fetch current authenticated user session |
| `POST` | `/auth/logout` | Authenticated | Invalidate current session |

---

## 2. Menu Catalog Endpoints (`/api/v1/menu`)

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/menu` | Public | Fetch available menu items with category & price filtering |
| `GET` | `/menu/categories` | Public | Fetch all menu categories with meal periods |
| `GET` | `/menu/:id` | Public | Fetch single menu item detail |
| `POST` | `/menu` | Owner Only | Create a new menu item (triggers Socket.IO broadcast) |
| `PUT` | `/menu/:id` | Owner Only | Update menu item details, price, prep time |
| `PATCH` | `/menu/:id/availability` | Owner Only | Toggle available / sold out status (instant sync) |
| `DELETE` | `/menu/:id` | Owner Only | Soft delete / archive menu item |

---

## 3. Order Management Endpoints (`/api/v1/orders`)

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/orders` | Customer | Place an order with server-side price validation & slot booking |
| `GET` | `/orders/my` | Customer | Fetch current customer order history & active orders |
| `GET` | `/orders/:id` | Authenticated | Get full details of order (isolated to owner or customer owner) |
| `GET` | `/orders/owner/all` | Owner Only | Complete live order list with customer details, filters, pagination |
| `PATCH` | `/orders/:id/status` | Owner Only | Transition order lifecycle (`CONFIRMED`, `PREPARING`, `READY`, `COMPLETED`) |
| `POST` | `/orders/:id/verify-pickup` | Owner Only | Verify customer QR token and finalize order handover |
| `POST` | `/orders/:id/cancel` | Authenticated | Customer (if unconfirmed) or Owner cancellation |

---

## 4. Payment Endpoints (`/api/v1/payments`)

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/payments/create-order` | Customer | Initialize Razorpay / Dev Simulator order |
| `POST` | `/payments/verify` | Customer | Server-side cryptographic signature verification & atomic status update |
| `POST` | `/payments/simulate-success` | Dev/Public | Test simulator endpoint for local development without gateway keys |
| `GET` | `/payments/summary` | Owner Only | Owner payment reconciliation & gateway transaction log |

---

## 5. Pickup Scheduling Endpoints (`/api/v1/pickup`)

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/pickup/slots` | Public | Dynamic pickup slots for today with remaining capacities |
| `POST` | `/pickup/reserve` | Customer | Internal atomic reservation during checkout |

---

## 6. Kitchen & Queue Optimization (`/api/v1/kitchen`)

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/kitchen/kds` | Owner Only | KDS feed (Tickets by Order, Item Batches, Pickup Handover) |
| `GET` | `/kitchen/queue` | Owner Only | Intelligent queue scheduling with priority scores & ETA explanations |
| `GET` | `/kitchen/batches` | Owner Only | Optimized batch preparation suggestions (e.g. 6 Veg Burgers) |

---

## 7. Inventory & Recipes (`/api/v1/inventory`)

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/inventory` | Owner Only | Stock list, low-stock flags, reorder thresholds |
| `POST` | `/inventory` | Owner Only | Add new raw material or ingredient |
| `PUT` | `/inventory/:id` | Owner Only | Restock or adjust ingredient inventory |
| `GET` | `/inventory/recipes` | Owner Only | Fetch recipe configurations mapped to menu items |
| `POST` | `/inventory/recipes` | Owner Only | Save / update ingredient requirements per food item |
| `GET` | `/inventory/waste` | Owner Only | Waste history and analytics |
| `POST` | `/inventory/waste` | Owner Only | Log spoiled or discarded food with reasons |

---

## 8. Intelligence & Analytics (`/api/v1/analytics`)

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/analytics/overview` | Owner Only | Real-time KPI counters (active orders, revenue, gross contribution) |
| `GET` | `/analytics/recommendations` | Customer | Smart Picks personalized recommendations for active user |
| `GET` | `/analytics/planner` | Owner Only | "What Should I Prepare Today?" AI preparation planner |
| `GET` | `/analytics/forecasting` | Owner Only | Real ML demand forecast for upcoming meal periods |
| `GET` | `/analytics/profitability` | Owner Only | Gross margin breakdown per menu item and low-margin warnings |
| `GET` | `/analytics/reports/sales` | Owner Only | Sales summary with CSV export capability |

---

## 9. Socket.IO Real-Time Protocol Specification

### Broadcast Events
- `menu:item:created` -> Emitted to all clients when owner creates food item.
- `menu:item:updated` -> Emitted to all clients on price, description, or recipe change.
- `menu:item:availability_changed` -> Emitted immediately when item marked sold out or restored.
- `canteen:status_changed` -> Emitted when owner toggles open/closed state.

### Targeted Events
- `order:new` -> Emitted to `room:owner` with sound trigger payload.
- `order:status_updated` -> Emitted to `room:order_{orderId}` and `room:customer_{userId}`.
- `inventory:low_stock` -> Emitted to `room:owner` when threshold crossed.
