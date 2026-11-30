# QUICKBITE — MISSING MODULES REPORT

**Date:** November 30, 2026

## Missing or Disconnected Modules Identified in Codebase

1. **Official Razorpay Gateway Integration (`backend/src/modules/payments/`, `frontend/`)**
   - Missing `razorpay` official Node.js SDK dependency and server-side `orders.create` call.
   - Missing Razorpay Checkout script (`checkout.razorpay.com/v1/checkout.js`) integration in frontend.
   - Missing `POST /api/v1/payments/webhook` with raw-body HMAC verification and idempotent event store (`WebhookEvent` model).
   - Missing Razorpay refund initiation endpoint and status tracking.

2. **Owner Payment Management Workspace (`frontend/src/pages/owner/PaymentsPage.tsx`)**
   - No UI page in `/owner/*` for viewing total collected, pending, failed, simulated, and refunded payments, searching/filtering by date range, or initiating refunds.

3. **Functional Audit Logging (`backend/src/services/audit.ts`, `frontend/src/pages/owner/AuditLogsPage.tsx`)**
   - `AuditLog` Mongoose model exists, but zero controllers create audit records.
   - No Owner Portal Audit History page or `GET /api/v1/analytics/audit-logs` endpoint.

4. **Persistent Canteen Settings & Open/Close Control (`backend/src/models/CanteenSettings.ts`, `backend/src/modules/settings/`)**
   - `OwnerLayout.tsx` uses ephemeral `useState(true)`. No backend persistence, API, checkout enforcement, or customer-facing closure banner.

5. **Real QR Code Generation & Owner Scanner (`frontend/`)**
   - No QR image generator (`qrcode.react` / `qrcode`) on `OrderTrackingPage.tsx`.
   - No QR scanner / token verification modal in Owner Portal (`LiveOrdersPage` / `KdsPage`).

6. **Safe Seeding & Owner Bootstrap Commands (`backend/package.json`, `backend/src/scripts/`)**
   - Missing `seed:demo`, `seed:production-safe`, and `bootstrap:owner` scripts.

7. **Refresh Token & Session Revocation (`backend/src/models/RefreshToken.ts`, `auth.controller.ts`)**
   - Missing refresh token issuance, rotation, and revocation on logout.

8. **Inventory Movement History & Recipe Consumption Automation (`backend/src/models/InventoryMovement.ts`)**
   - No automatic stock deduction/reservation tied to order lifecycle, and no inventory movement ledger.

9. **Customer Favourites, Ratings/Feedback & Sales CSV Export**
   - `Review` model exists, but no routes/controllers/UI for submitting or viewing ratings.
   - No customer favourites endpoint or UI toggle.
   - No Owner CSV sales export download or Owner Sales Reports page.

10. **Data-Driven ML Endpoints (`ml-service/main.py`, `analytics.controller.ts`)**
    - Missing `POST /forecast`, `POST /recommendations`, and `POST /queue-predict` accepting real MongoDB-aggregated payloads instead of hardcoded arrays.
