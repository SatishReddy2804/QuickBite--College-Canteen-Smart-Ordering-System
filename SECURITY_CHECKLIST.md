# QUICKBITE — SECURITY & COMPLIANCE CHECKLIST

---

## 1. Authentication & Session Security
- [x] Passwords hashed with bcrypt (salt factor 10) before persistence.
- [x] JWT signed using separate 256-bit secrets for access and refresh tokens.
- [x] Role-Based Access Control (RBAC): Every protected endpoint verifies `req.user.role === 'OWNER'` or `'CUSTOMER'`.
- [x] Customer data isolation: Customers can never query another customer's orders, cart, or profile.
- [x] Owner accounts protected: Public registration never grants `OWNER` role. Owner accounts bootstrap via authenticated administrative seed or direct DB initialization.

## 2. API & Network Hardening
- [x] Helmet security headers applied (Content-Security-Policy, X-Frame-Options, HSTS).
- [x] CORS origin validation strictly configured to client domains.
- [x] Rate limiting: General API limited to 300 requests / 15 minutes; Auth endpoints limited to 20 requests / 15 minutes.
- [x] Input validation with Zod schemas on all mutating endpoints.
- [x] No raw database query interpolation (prevents NoSQL injection).

## 3. Financial & Payment Integrity
- [x] Client-provided prices, totals, or discounts are NEVER trusted; backend recalculates subtotal, taxes, and final payable amounts directly from authoritative database records.
- [x] Razorpay payment verification uses HMAC SHA256 cryptographic signature comparison.
- [x] Idempotency: Webhook events and payment completions verify prior processing before state changes to prevent duplicate token assignment or duplicate stock deductions.
- [x] No sensitive payment credentials (card numbers, CVVs, bank secrets) are ever accepted or stored.
- [x] Development simulator clearly records `isSimulated: true` in audit logs and payment records.

## 4. Real-time & WebSocket Protection
- [x] Socket.IO connection handshake validates JWT tokens for user identity.
- [x] Role-specific rooms (`room:owner`, `room:kitchen`) reject unauthorized join attempts.
- [x] Socket updates are emitted ONLY after persistent database commits succeed.
