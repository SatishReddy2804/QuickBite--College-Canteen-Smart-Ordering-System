<div align="center">QuickBite
College Canteen Smart Ordering System
Smart Ordering. Faster Service. Better Campus Dining.

A full-stack campus food-ordering and canteen-operations platform with separate customer and owner experiences, live order updates, kitchen workflows, inventory controls, payment handling, and data-driven operational intelligence.



</div>Contents
- Overview
- Problem and Solution
- Product Capabilities
  - Customer Portal
  - Owner Portal
  - Kitchen and Queue Operations
  - Inventory and Waste Management
  - Payments and Financial Operations
- AI and Data Intelligence
  - Demand Forecasting
  - Smart Picks Recommendations
  - Preparation Planner and Restocking
  - Queue Intelligence
- System Architecture
- Customer and Owner Workflows
- Real-Time Communication
- Data Model
- Technology Stack
- API Reference
- Repository Structure
- Local Development
- Environment Configuration
- Docker
- Deployment
- Testing
- Security Notes
- Project Documentation
- Potential Improvements
- Contributing
- License
Overview
QuickBite is a college canteen smart ordering and management system. It brings the customer-facing food-ordering experience and the canteen's operational workflows into one application.

The platform is organized around two role-based portals:
Portal	Primary users	Main purpose
Customer	Students, faculty, and campus visitors	Browse available food, place orders, select pickup options, pay, and follow order progress.
Owner	Canteen owner and authorized operators	Manage the menu, orders, kitchen queue, inventory, recipes, payments, reports, and operating status.
The application uses a React and TypeScript frontend, an Express and Node.js API, MongoDB persistence, Socket.IO events, and a Python FastAPI intelligence service. The backend also contains deterministic fallback calculations for selected intelligence workflows when the Python service is unavailable.
Problem and Solution
Campus canteens often rely on walk-up ordering and disconnected manual processes. During busy meal periods this can create queues, uncertainty about availability, coordination overhead, and limited visibility into stock and demand.
Traditional challenge	QuickBite capability	Practical value
Customers wait to place an order	Digital menu and online ordering	Customers can browse and submit orders before reaching the counter.
Customers cannot easily follow preparation progress	Order tracking and Socket.IO updates	Order status can be reflected in the customer experience in real time.
Kitchen staff need a shared view of incoming work	Kitchen Display System and queue view	Orders are presented in an operational workspace.
Stock is difficult to track alongside orders	Ingredient and direct-stock tracking	Operators can review quantities, movements, and stock warnings.
Recipes and ingredient requirements are disconnected	Recipe-to-menu-item mapping	Recipe requirements can inform stock capability and reservation.
Demand and waste are hard to compare	Forecasting, preparation suggestions, and waste records	Owners can use recorded history to support preparation decisions.
Sales and payment information is spread across workflows	Payment workspace and sales reports	Owners can review payment and sales information in one portal.
Product Capabilities
Customer Portal
The customer experience includes:
- Customer registration and login.
- Public menu and category browsing.
- Availability-aware menu items.
- Search and menu discovery.
- Customer favourites.
- Smart Picks recommendations.
- Cart management, quantities, and item notes/customization fields.
- Pickup-slot selection and scheduled order information.
- Order placement with server-calculated pricing.
- Razorpay payment flow when credentials are configured.
- Pay-at-counter option.
- Order history and individual order tracking.
- Pickup verification token display.
- Item reviews and order feedback.
Typical customer journey
1. Register or sign in.
2. Browse the menu and check item availability.
3. Add items to the cart and review the order.
4. Choose an available pickup option.
5. Place the order.
6. Complete an available payment method.
7. Follow order progress.
8. Present the pickup verification token when collecting the order.
9. Submit feedback or a review where eligible.
Owner Portal
The owner workspace includes dedicated pages and backend capabilities for:
Module	Operational purpose
Dashboard	Review canteen activity and key operational summaries.
Live Orders	Monitor incoming orders and update their progress.
Kitchen Display System	Present active kitchen tickets in a focused preparation view.
Intelligent Queue	Review queue ordering and apply priority overrides.
Menu Management	Create, update, archive, and manage menu availability and categories.
Inventory	Maintain ingredient and direct-stock quantities, costs, and thresholds.
Recipe Management	Map menu items to ingredient quantities.
AI Preparation Planner	Review suggested preparation quantities and related risks.
Demand Forecasting	Inspect demand estimates and the data-sufficiency/model information returned by the forecasting service.
Profitability	Review revenue, costs, and item-level profitability information.
Food Waste	Record waste and review associated quantities and estimated cost.
Payments	Review payment information and owner payment operations, including refund initiation routes.
Sales Reports	Review sales reporting data.
Audit Logs	Review recorded administrative and operational actions.
Feedback	Review customer feedback and item reviews.
Settings	Manage the canteen's operating status and settings.
The UI contains these owner areas, but the presence of a page should not be interpreted as proof that every external integration or production configuration is active. See Security Notes and Deployment.
Kitchen and Queue Operations
The backend provides order and kitchen workflows including:
- Owner-facing kitchen feed.
- Intelligent queue retrieval.
- Queue priority override endpoint.
- Order status history.
- Customer and owner order views.
- Pickup verification endpoint.
- Pickup-slot release when an order is cancelled.
- Inventory reservation release during eligible cancellation flows.
- Queue priority scoring with starvation-prevention logic covered by the backend test suite.
The queue implementation is part of the Node.js backend. The Python /queue-predict endpoint is a separate workload prediction capability; it should not be assumed to drive every live queue decision.
Inventory and Waste Management
QuickBite supports two menu stock approaches in its backend inventory service:
- Direct stock: stock is tracked against a menu item.
- Recipe-based stock: a menu item's recipe maps it to ingredient inventory requirements.
The inventory domain includes:
- Ingredient records, units, quantities, and cost per unit.
- Reorder thresholds and target stock levels.
- Recipe records linked to menu items and ingredients.
- Inventory movement history.
- Stock reservation and release paths used by order workflows.
- Low-stock notifications.
- Reorder suggestions based on recent recorded usage and configured thresholds.
- Waste records with quantity, reason, and estimated cost.
When a recipe is configured, its ingredient requirements can be used to calculate whether the available ingredients support a menu item. The order flow can reserve direct stock or recipe ingredients and includes compensating rollback logic if a reservation operation fails. Cancellation logic releases eligible reservations. Actual stock consumption and movement behaviour depends on the order lifecycle path and should be reviewed in the service implementation before changing business rules.

Waste cost can be derived from configured recipe ingredient costs or a menu item's variable cost when those records are available. An owner-supplied estimate can also be recorded.
Payments and Financial Operations
The payment module includes code paths for:
- Razorpay order creation through the Razorpay Node SDK when configured.
- Server-side amount calculation in paise from the stored order total.
- Razorpay payment signature verification using HMAC SHA-256 and timing-safe comparison.
- Razorpay webhook signature verification using the raw request body.
- Webhook event deduplication through a persisted webhook-event record.
- Payment status synchronization and reconciliation paths.
- Pay-at-counter handling.
- Development payment simulation, controlled by a non-production configuration flag.
- Owner payment listing and summary endpoints.
- Refund initiation.
Production payment setup requires valid Razorpay credentials and a correctly configured webhook secret and webhook URL. A simulator is a development aid, not a payment gateway. The backend configuration explicitly disables the simulator in production. Do not treat a successful local or simulated payment as evidence that live Razorpay transactions have been tested.
AI and Data Intelligence
QuickBite contains a Python FastAPI service for demand forecasting, recommendations, and queue workload estimation. Some owner intelligence features are also assembled by the Node.js backend from MongoDB records.

The implementation is designed to expose data-sufficiency information rather than present every output as a trained-model prediction.
Demand Forecasting
The Python POST /forecast endpoint accepts menu items, historical daily sales observations, and a target date/meal period. The forecasting implementation uses three data-sufficiency tiers per menu item:
State	Historical observations	Behaviour
INSUFFICIENT_DATA	Fewer than 10 daily observations	Uses an empirical-mean/confirmed-scheduled-demand fallback and reports that there is not enough history for baseline evaluation.
BASELINE_HEURISTIC	10–49 daily observations	Uses a 7-day weighted moving average, with a day-of-week blend when enough comparable observations exist.
TRAINED_MODEL	50 or more daily observations	Builds time-series features and evaluates a trained regression model using a chronological split.
For the trained tier, the service attempts to use RandomForestRegressor when scikit-learn is available. If that dependency cannot be loaded or is disabled, it uses a pure-NumPy Ridge regression fallback. The implemented feature set includes:
- Cyclical day-of-week features (dow_sin, dow_cos).
- Weekend indicator.
- Previous-day sales (lag_1).
- Same-weekday lag (lag_7).
- Three-day rolling average.
The service computes holdout MAE, RMSE, and MAPE where applicable. These are calculated from the chronological validation observations; they are not fixed product accuracy claims. MAPE is omitted when there are no non-zero actual values.

If the Python service cannot be reached, the Node.js forecasting controller returns a simpler empirical fallback based on actual MongoDB sales history and marks the engine/model accordingly. That fallback is not a trained ML prediction.
Smart Picks Recommendations
The backend recommendation route builds recommendations from currently available menu items and data such as:
- Customer order history (when authenticated).
- Item popularity from recorded orders.
- Item ratings and review counts.
- Customer dietary preferences and favourite categories.
- Meal-period context.
- Current menu and stock availability.
The recommendation implementation includes a cold-start strategy for guests or customers without useful personal history. The route is implemented in the Node.js analytics controller; the Python service also exposes a separate /recommendations endpoint. The existence of that Python endpoint does not mean the Node.js customer route necessarily delegates every recommendation request to it.
Preparation Planner and Restocking
The owner preparation planner combines forecasting output, confirmed orders, stock capability, recorded waste, and saved preparation suggestions. It can surface shortage and waste risk indicators and supports planner actions through the backend.

The inventory GET /your-target endpoint is a separate restocking/demand view. Its implementation examines recent non-cancelled, non-failed, non-simulated order history, scheduled orders for the target date, recipe requirements, and current inventory. It labels the forecast method according to the amount of comparable historical data available.

These outputs are decision-support suggestions. They do not replace owner judgement or guarantee demand, stock availability, or reduced waste.
Queue Intelligence
The Python POST /queue-predict endpoint accepts queue/workload information and returns a preparation-time estimate. The Node.js kitchen module separately implements queue ordering and priority overrides. Keep these concepts distinct when integrating or evaluating the services.
Intelligence Service Flow
```mermaid
flowchart TD
    A[Customer and Owner Portals] --> B[Node.js Express API]
    B --> C[(MongoDB Sales, Menu, Orders and Inventory)]
    B --> D[Python FastAPI Service]
    D --> E[Demand Forecasting]
    D --> F[Recommendation Scoring]
    D --> G[Queue Workload Prediction]
    E --> H[Forecast and Validation Metadata]
    F --> I[Recommendation Results]
    G --> J[Estimated Workload / Preparation Time]
    H --> B
    I --> B
    J --> B
    B --> K[Owner and Customer Experiences]
    B --> L[Deterministic Fallbacks when ML is unavailable]
```
System Architecture
```mermaid
flowchart TB
    subgraph Client["Client Layer"]
        Customer["Customer Portal<br/>React + TypeScript"]
        Owner["Owner Portal<br/>React + TypeScript"]
    end

    subgraph Hosting["Web Hosting"]
        Netlify["Netlify<br/>Frontend deployment"]
    end

    subgraph Application["Application Services"]
        API["Node.js + Express REST API"]
        Realtime["Socket.IO"]
        ML["Python FastAPI<br/>Intelligence service"]
    end

    subgraph Storage["Persistence"]
        Mongo[("MongoDB")]
    end

    Gateway["Browser"] --> Netlify
    Netlify --> Customer
    Netlify --> Owner
    Customer -->|HTTPS REST| API
    Owner -->|HTTPS REST| API
    Customer <-->|Socket.IO| Realtime
    Owner <-->|Socket.IO| Realtime
    API <--> Mongo
    API -->|HTTP inference requests| ML
    API -->|Payment API calls| Razorpay["Razorpay (when configured)"]
```
The repository includes Dockerfiles and deployment descriptors for the backend and ML service, plus Netlify configuration for the frontend. The diagram represents the intended application components; it does not assert that every hosted service is currently healthy.
Customer and Owner Workflows
Customer ordering workflow
```mermaid
flowchart TD
    A[Register or Sign In] --> B[Browse Menu]
    B --> C[Select Items]
    C --> D[Review Cart]
    D --> E[Choose Pickup Option]
    E --> F[Place Order]
    F --> G{Payment Method}
    G -->|Razorpay configured| H[Complete Gateway Checkout]
    G -->|Pay at Counter| I[Counter Payment Flow]
    H --> J[Track Order]
    I --> J
    J --> K[Pickup Verification]
    K --> L[Feedback or Review]
```
Owner operational workflow
```mermaid
flowchart TD
    A[Owner Sign In] --> B[Dashboard]
    B --> C[Live Orders]
    C --> D[Kitchen Display / Queue]
    D --> E[Update Order Status]
    B --> F[Menu and Inventory]
    F --> G[Recipes and Stock Movements]
    B --> H[Forecasting and Preparation Planner]
    H --> I[Review Preparation Suggestions]
    B --> J[Payments and Sales Reports]
    B --> K[Feedback and Audit Logs]
    B --> L[Canteen Settings]
```
Real-Time Communication
The Node.js server uses Socket.IO for event-driven updates. The implementation supports authenticated sockets and permits unauthenticated guest connections for public broadcasts. When a token is supplied, it is verified; invalid or expired tokens are rejected.

The code uses role/customer/order rooms, including:
Room	Intended audience
room:owner	Authenticated owner sessions
room:kitchen	Authenticated owner sessions for kitchen updates
room:customer_<userId>	A customer's authenticated session
room:order_<orderId>	An authorized customer for that order or an owner
The join:order handler checks the order's customer ownership or owner role before joining the order room.

Events implemented by the socket helper include:
- menu:item:created
- menu:item:updated
- menu:item:availability_changed
- menu:item:deleted
- order:created
- order:status_updated
- payment:updated
- pickup:slot_updated
- inventory:low_stock
- canteen:status_changed
- review:created
Socket notifications complement the REST API; persisted database records remain the source of truth.
Data Model
MongoDB is accessed through Mongoose models. The repository defines the following model files:
Model	Responsibility
User	Customer and owner identity/profile data.
RefreshToken	Refresh-token persistence.
Category	Menu categories.
MenuItem	Food item details, pricing, availability, and stock mode fields.
Order	Customer order, items, lifecycle, pickup and payment status.
PickupSlot	Pickup window capacity and reservation counts.
Payment	Payment gateway, amount, status, and reconciliation details.
WebhookEvent	Payment webhook event deduplication.
Inventory	Ingredient stock, reservations, thresholds, and costs.
InventoryMovement	Stock movement history.
Recipe	Menu-item ingredient requirements.
WasteRecord	Recorded preparation/ingredient waste and estimated cost.
PreparationSuggestion	Saved preparation-planner decisions/suggestions.
Review	Menu-item ratings and reviews.
OrderFeedback	Order-specific customer feedback.
CanteenSettings	Canteen operational settings.
AuditLog	Recorded operational/security actions.
See [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) for the repository's schema documentation. Model definitions and controller usage should be treated as authoritative where documentation wording differs.
Technology Stack
Versions below are taken from the checked-in package manifests. Ranges beginning with ^ are the declared dependency ranges, not a claim about the exact version installed in every environment.
Layer	Technology	Declared version / range	Purpose
Frontend	React	^18.3.1	Component-based user interface.
Frontend	React DOM	^18.3.1	Browser rendering.
Frontend	TypeScript	^5.7.3	Static typing.
Frontend	Vite	^6.0.7	Development server and production build.
Frontend	React Router	^7.1.3	Client-side routing.
Frontend	Tailwind CSS	^3.4.17	Styling utilities.
Frontend	Recharts	^2.15.0	Data visualizations.
Frontend	Socket.IO Client	^4.8.1	Real-time browser connection.
Frontend	qrcode.react	^4.2.0	QR-code rendering components.
Backend	Node.js / Express	Express ^4.21.2	HTTP API.
Backend	TypeScript	^5.7.3	Backend language and compilation.
Backend	Mongoose	^8.9.5	MongoDB object modelling.
Backend	Socket.IO	^4.8.1	Real-time server events.
Backend	Zod	^3.24.1	Request/data validation.
Backend	JSON Web Token	^9.0.2	Token-based authentication.
Backend	bcryptjs	^2.4.3	Password hashing.
Backend	Helmet	^8.0.0	HTTP security headers.
Backend	express-rate-limit	^7.5.0	Request rate limiting.
Payments	Razorpay	^2.9.8	Payment gateway SDK.
Backend	Axios	^1.7.9	HTTP calls to the ML service.
Backend	Vitest	^3.0.4	Automated backend tests.
Intelligence	FastAPI	>=0.115.0	Python inference API.
Intelligence	NumPy	>=1.26.0	Numerical computation.
Intelligence	pandas	>=2.2.0	Data handling dependency.
Intelligence	scikit-learn	>=1.5.0	Random Forest regression when available.
Intelligence	XGBoost	>=2.1.0	Declared Python dependency; not identified as the active forecasting model in the inspected forecast path.
Intelligence	pytest	>=8.3.0	Python tests.
DevOps	Docker / Docker Compose	Configuration-defined	Containerized services and local orchestration.
Hosting	Netlify / Render	Configuration-defined	Frontend and service deployment targets.
API Reference
The backend mounts the following route groups under /api/v1. Authorization labels are based on route middleware. Endpoint behaviour and request/response schemas should be checked in the linked route/controller files before building an external client.
Module	Method	Endpoint	Access	Purpose
Auth	POST	/auth/register	Public + rate limited	Register a customer.
Auth	POST	/auth/login	Public + rate limited	Sign in.
Auth	POST	/auth/refresh	Public token flow	Refresh access token.
Auth	GET	/auth/me	Authenticated	Get current user.
Auth	POST	/auth/logout	Optional auth	Log out.
Auth	GET	/auth/favorites	Authenticated	Get favourites.
Auth	POST	/auth/favorites/:menuItemId	Authenticated	Toggle a favourite.
Menu	GET	/menu	Public	List menu items.
Menu	GET	/menu/categories	Public	List categories.
Menu	GET	/menu/:id	Public	Get a menu item.
Menu	POST	/menu	Owner	Create menu item.
Menu	PUT	/menu/:id	Owner	Update menu item.
Menu	PATCH	/menu/:id/availability	Owner	Update availability.
Menu	DELETE	/menu/:id	Owner	Delete/archive menu item.
Menu	POST	/menu/categories	Owner	Create category.
Orders	POST	/orders	Authenticated	Create order.
Orders	GET	/orders/my	Authenticated	List current customer's orders.
Orders	GET	/orders/owner/all	Owner	List owner orders.
Orders	GET	/orders/:id	Authenticated, ownership checked in controller	Get order.
Orders	PATCH	/orders/:id/status	Owner	Update order status.
Orders	POST	/orders/verify-pickup	Owner	Verify pickup token.
Orders	POST	/orders/:id/cancel	Authenticated	Cancel an eligible order.
Payments	POST	/payments/create-order	Authenticated	Create/reuse payment order.
Payments	POST	/payments/verify	Authenticated	Verify payment.
Payments	POST	/payments/sync-status	Authenticated	Synchronize payment status.
Payments	POST	/payments/mark-failed	Authenticated	Mark payment failed/cancelled.
Payments	POST	/payments/pay-at-counter	Authenticated	Select counter payment flow.
Payments	POST	/payments/simulate-success	Authenticated; simulator config gated	Development simulation.
Payments	GET	/payments/order/:orderId	Authenticated	Get order payment details.
Payments	GET	/payments/summary	Owner	Payment summary.
Payments	GET	/payments/owner/list	Owner	Owner payment list.
Payments	POST	/payments/:id/refund	Owner	Initiate refund.
Pickup	GET	/pickup/slots	Public	Get pickup slots.
Kitchen	GET	/kitchen/kds	Owner	Get KDS feed.
Kitchen	GET	/kitchen/queue	Owner	Get intelligent queue.
Kitchen	PATCH	/kitchen/queue/:orderId/override	Owner	Override queue priority.
Inventory	GET	/inventory	Owner	List inventory.
Inventory	POST	/inventory	Owner	Create inventory item.
Inventory	PUT	/inventory/:id	Owner	Update inventory item.
Inventory	GET	/inventory/movements	Owner	List stock movements.
Inventory	GET	/inventory/reorder-suggestions	Owner	Get reorder suggestions.
Inventory	GET	/inventory/recipes	Owner	List recipes.
Inventory	POST	/inventory/recipes	Owner	Save recipe.
Inventory	DELETE	/inventory/recipes/:id	Owner	Delete recipe.
Inventory	GET	/inventory/waste	Owner	List waste records.
Inventory	POST	/inventory/waste	Owner	Record waste.
Inventory	GET	/inventory/your-target	Owner	Get demand/restocking intelligence.
Analytics	GET	/analytics/recommendations	Public or authenticated	Get Smart Picks recommendations.
Analytics	GET	/analytics/overview	Owner	Owner dashboard summary.
Analytics	GET	/analytics/planner	Owner	Get preparation suggestions.
Analytics	POST	/analytics/planner/action	Owner	Update planner suggestion/action.
Analytics	GET	/analytics/forecasting	Owner	Get demand forecasts.
Analytics	GET	/analytics/profitability	Owner	Get profitability analytics.
Analytics	GET	/analytics/reports/sales	Owner	Get sales reports.
Analytics	GET	/analytics/audit-logs	Owner	Get audit records.
Reviews	GET	/reviews/summary	Public	Get ratings summary.
Reviews	GET	/reviews/menu/:menuItemId	Public	Get item reviews.
Reviews	GET	/reviews/eligible-orders/:menuItemId	Authenticated	Get eligible orders for item review.
Reviews	POST	/reviews	Authenticated	Create item review.
Reviews	GET	/reviews/order/my	Authenticated	Get current user's order feedback.
Reviews	GET	/reviews/order/:orderId	Authenticated	Get order feedback.
Reviews	POST	/reviews/order	Authenticated	Submit order feedback.
Reviews	PUT	/reviews/order/:orderId	Authenticated	Update order feedback.
Reviews	GET	/reviews/owner/feedback	Owner	Get owner feedback.
Reviews	GET	/reviews/owner/item-reviews	Owner	Get owner item reviews.
Settings	GET	/settings/canteen	Public	Get canteen status.
Settings	PUT	/settings/canteen	Owner	Update canteen status.
Python ML service
The FastAPI service exposes these endpoints separately from the Node.js API:
Method	Endpoint	Purpose
GET	/health	Service/dependency health information.
POST	/forecast	Demand forecasting and validation metadata.
POST	/recommendations	Recommendation scoring response.
POST	/queue-predict	Queue workload / preparation-time prediction.
The FastAPI service does not use the /api/v1 prefix. Its request and response models are defined in [models.py](ml-service/models.py).
Repository Structure
QuickBite/
├── backend/
│   ├── src/
│   │   ├── __tests__/          # Vitest suites
│   │   ├── config/             # Environment and runtime configuration
│   │   ├── middleware/         # Authentication and error handling
│   │   ├── models/             # Mongoose models
│   │   ├── modules/            # Auth, menu, orders, payments, etc.
│   │   ├── scripts/            # Owner bootstrap and safe seed scripts
│   │   ├── services/           # Inventory, time, audit services
│   │   ├── sockets/            # Socket.IO setup and event helpers
│   │   ├── app.ts
│   │   └── server.ts
│   ├── Dockerfile
│   ├── package.json
│   └── tsconfig.json
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── contexts/
│   │   ├── pages/
│   │   │   ├── auth/
│   │   │   ├── customer/
│   │   │   └── owner/
│   │   ├── services/
│   │   └── types/
│   ├── package.json
│   └── vite.config.ts
├── ml-service/
│   ├── main.py
│   ├── models.py
│   ├── test_main.py
│   ├── requirements.txt
│   └── Dockerfile
├── API_DOCUMENTATION.md
├── DATABASE_SCHEMA.md
├── DEPLOYMENT_GUIDE.md
├── ML_MODEL_REPORT.md
├── PROJECT_AUDIT.md
├── PROJECT_COMPLETION_AUDIT.md
├── SECURITY_CHECKLIST.md
├── SECURITY_REMEDIATION_REPORT.md
├── SYSTEM_ARCHITECTURE.md
├── TESTING_REPORT.md
├── docker-compose.yml
├── netlify.toml
└── render.yaml
Local Development
Prerequisites
Install the following before starting:
- Node.js and npm.
- Python 3.10 or later (use a version compatible with the pinned/resolved Python dependencies in your environment).
- MongoDB locally or a MongoDB connection string.
- Git.
- Optional: Docker Desktop / Docker Engine for the Compose workflow.
1. Clone the repository
git clone https://github.com/SatishReddy2804/QuickBite--College-Canteen-Smart-Ordering-System.git
cd QuickBite--College-Canteen-Smart-Ordering-System
2. Configure environment files
Copy the root .env.example values into the appropriate service-specific .env files:
- backend/.env for the Node.js API.
- ml-service/.env for the Python service, if local overrides are needed.
- frontend/.env for Vite-exposed variables.
Use your own secrets and provider credentials. Do not commit .env files.
3. Install backend dependencies
cd backend
npm ci
npm run build
npm run dev
The backend development server uses port 5000 by default. Its API base is http://localhost:5000/api/v1.
4. Install frontend dependencies
In a second terminal:
cd frontend
npm ci
npm run dev
Vite normally serves the frontend at http://localhost:5173.
5. Run the Python intelligence service
In a third terminal:
cd ml-service
python -m venv .venv
Activate the environment:

Windows PowerShell
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
macOS / Linux
source .venv/bin/activate
python -m pip install --upgrade pip
pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
The ML service health endpoint is http://localhost:8000/health.
6. Database and owner bootstrap
Make sure MongoDB is running and MONGODB_URI points to the intended database.

The backend package provides these scripts:
npm run seed:production-safe
npm run bootstrap:owner
Use the safe seed script for non-destructive seeding. The seed and seed:demo scripts invoke the demo seed with --confirm-reset; inspect backend/src/seed.ts before running them because demo seeding is destructive and can clear existing collections. Do not run destructive seeding against a production database.

The owner bootstrap script reads its configuration from the backend environment. Set a unique owner email and a strong password in your local environment; never copy example credentials into a public repository.
7. Open QuickBite
- Frontend: http://localhost:5173
- Backend health: http://localhost:5000/health
- Backend API base: http://localhost:5000/api/v1
- ML health: http://localhost:8000/health
Start MongoDB, the ML service, the backend, and the frontend in that order when running them separately.
Environment Configuration
The checked-in .env.example is the starting point. The table below groups the variables by service; values are intentionally omitted.
Backend (backend/.env)
Variable	Purpose
NODE_ENV	Runtime environment (development / production).
PORT	HTTP server port.
MONGODB_URI	MongoDB connection string.
JWT_ACCESS_SECRET	Access-token signing secret.
JWT_REFRESH_SECRET	Refresh-token signing secret.
JWT_ACCESS_EXPIRY	Access-token lifetime.
JWT_REFRESH_EXPIRY	Refresh-token lifetime.
CORS_ORIGIN	Comma-separated allowed frontend origins.
SOCKET_CORS_ORIGIN	Socket.IO allowed origins.
ML_SERVICE_URL	Base URL of the Python FastAPI service.
RAZORPAY_KEY_ID	Razorpay key ID.
RAZORPAY_KEY_SECRET	Razorpay API secret.
RAZORPAY_WEBHOOK_SECRET	Razorpay webhook signing secret.
OWNER_INIT_EMAIL	Initial owner bootstrap email.
OWNER_INIT_PASSWORD	Initial owner bootstrap password.
OWNER_INIT_NAME	Initial owner display name.
CAMPUS_TIMEZONE	Campus timezone used by time-sensitive operations.
ENABLE_DEV_PAYMENT_SIMULATOR	Enables the development payment simulator; production configuration rejects it.
ALLOW_COUNTER_ONLY_PAYMENTS	Production configuration switch for explicitly allowing counter-only payments without Razorpay credentials.
ML service (ml-service/.env)
Variable	Purpose
PORT	Service port.
PYTHON_ENV	Python service environment label.
CORS_ORIGINS	Comma-separated allowed origins.
MODEL_DIR	Model directory setting.
DISABLE_SKLEARN	Optional switch to bypass scikit-learn loading and use the NumPy Ridge fallback.
FORCE_SKLEARN	Windows override to attempt scikit-learn loading.
Frontend (frontend/.env)
Variable	Purpose
VITE_API_URL	Backend API base URL.
VITE_SOCKET_URL	Socket.IO server URL.
VITE_RAZORPAY_KEY_ID	Public Razorpay key ID used by the browser checkout integration.
VITE_APP_NAME	Application display name.
VITE_ENABLE_DEV_PAYMENT_SIMULATOR	Frontend visibility/configuration for the development simulator.
Only variables prefixed with VITE_ are exposed to the browser bundle. Never place private secrets in frontend variables. Keep backend secrets server-side and use real provider credentials only in a secure deployment environment.
Docker
The repository contains:
- backend/Dockerfile
- ml-service/Dockerfile
- docker-compose.yml
The Compose file defines MongoDB, the ML service, and the backend. The frontend is not a Compose service in the checked-in configuration; it can be run with the local Vite commands above or deployed through Netlify.

Build and start the Compose services from the repository root:
docker compose up --build
To run in the background:
docker compose up --build -d
To stop the services:
docker compose down
To stop and remove the named MongoDB data volume as well (destructive to local database data):
docker compose down -v
The Compose file maps MongoDB to 27017, the backend to 5000, and the ML service to 8000. MongoDB data is stored in the mongodb_data named volume.

Configuration caution: the checked-in Compose file contains development/demo secret values and local CORS origins. Replace these with secure local-only values before using the stack beyond a disposable development environment. Do not reuse them in production.
Deployment
The repository includes deployment configuration for a Netlify frontend and two Render Docker services.
Component	Configured platform	Configuration
Frontend	Netlify	netlify.toml builds from frontend, runs npm ci && npm run build, and publishes dist.
Node.js API	Render	render.yaml defines a Docker web service rooted at backend.
Python ML API	Render	render.yaml defines a Docker web service rooted at ml-service.
Database	MongoDB	Supply MONGODB_URI to the backend; the Render descriptor expects it as a secret value.
Payments	Razorpay	Supply credentials and configure the webhook in the Razorpay dashboard.
Known project URLs
- Frontend: https://quickbite4clg.netlify.app
- Backend: https://quickbite-college-canteen-smart-ordering.onrender.com
- GitHub: QuickBite repository
These are the project URLs supplied for this README. They are not a live health-check result. Confirm service status and current environment variables in the hosting dashboards before relying on them.

Before deploying:
1. Set a production MongoDB connection string.
2. Set unique, strong JWT access and refresh secrets.
3. Set the exact frontend origins in CORS_ORIGIN and SOCKET_CORS_ORIGIN.
4. Set ML_SERVICE_URL to the deployed FastAPI service URL.
5. Configure Razorpay credentials and webhook secret if online payments are required.
6. Ensure ENABLE_DEV_PAYMENT_SIMULATOR is not enabled in production.
7. Configure owner bootstrap credentials securely.
8. Verify /health, customer login, owner access, ordering, Socket.IO, and payment flows after deployment.
See [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md) for the repository's deployment notes.
Testing
Available test commands
Backend
cd backend
npm test
npm run build
Python ML service
cd ml-service
python -m pytest -v
Frontend production build and type-check
cd frontend
npm run build
The repository contains backend Vitest files under backend/src/__tests__/ and Python tests in ml-service/test_main.py.

The checked-in TESTING_REPORT.md records a prior verification snapshot (dated November 27, 2026) and reports passing results for the checks listed there. Treat that report as historical documentation, not proof that the current checkout has just been executed successfully. Re-run the commands above in your environment to verify the current state.
Security Notes
Security-related implementation visible in the source includes:
- Password hashing with bcryptjs.
- JWT-based authentication and role middleware.
- Customer/owner route separation.
- Zod validation in mutating workflows.
- Helmet middleware and API rate limiting.
- CORS origin checks for Express and Socket.IO.
- Socket token validation when credentials are supplied.
- Ownership checks before joining order-specific socket rooms.
- Server-side order price calculation.
- Razorpay HMAC signature verification using timing-safe comparison.
- Webhook signature validation and duplicate-event handling.
- Audit recording in selected operational workflows.
Important: the repository's SECURITY_CHECKLIST.md, SECURITY_REMEDIATION_REPORT.md, PROJECT_AUDIT.md, and PROJECT_COMPLETION_AUDIT.md contain claims and audit findings that are not fully consistent with one another. The README therefore describes mechanisms verified in the source rather than treating every checklist item as a blanket certification. Perform an independent security review before production use, particularly around deployment secrets, owner bootstrap, payment configuration, order-state transitions, and database operational procedures.

No application can be described as “100% secure” based on a README or checklist.
Project Documentation
The repository contains additional technical documents:
Document	Description
[API_DOCUMENTATION.md](API_DOCUMENTATION.md)	API documentation and route notes.
[DATABASE_SCHEMA.md](DATABASE_SCHEMA.md)	MongoDB/Mongoose schema documentation.
[SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md)	Architecture and service communication notes.
[DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md)	Deployment configuration and guidance.
[ML_MODEL_REPORT.md](ML_MODEL_REPORT.md)	ML service and model notes.
[TESTING_REPORT.md](TESTING_REPORT.md)	Historical testing report.
[PROJECT_AUDIT.md](PROJECT_AUDIT.md)	Project audit findings.
[PROJECT_COMPLETION_AUDIT.md](PROJECT_COMPLETION_AUDIT.md)	Feature-level completion audit and status matrix.
[SECURITY_CHECKLIST.md](SECURITY_CHECKLIST.md)	Security checklist.
[SECURITY_REMEDIATION_REPORT.md](SECURITY_REMEDIATION_REPORT.md)	Security findings and remediation notes.
[IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md)	Implementation plan.
[IMPLEMENTATION_TRACKER.md](IMPLEMENTATION_TRACKER.md)	Implementation tracking notes.
[MISSING_MODULES_REPORT.md](MISSING_MODULES_REPORT.md)	Missing-module report.
Where a report conflicts with the latest source, inspect the source before relying on the report.
Potential Improvements
The following are potential next steps, not claims of completed functionality:
- Add end-to-end browser tests for the full customer and owner journeys.
- Add CI workflows for type-checking, backend tests, Python tests, and dependency/security scanning.
- Add structured API schemas (for example, generated OpenAPI documentation for the Express API).
- Add monitoring, structured alerting, and production readiness checks for dependent services.
- Expand concurrency and failure-recovery tests for inventory reservations, pickup capacity, and payment reconciliation.
- Add deployment smoke tests for the frontend, API, Socket.IO, and ML service.
- Document operational backup, restore, and database migration procedures.
Contributing
Contributions and suggestions are welcome.
1. Fork the repository.
2. Create a focused branch for your change.
3. Make the change and update relevant documentation.
4. Run the applicable build and test commands.
5. Open a pull request describing the change, its motivation, and verification performed.
For substantial changes, discuss the proposed behaviour before implementation so that customer, kitchen, inventory, and payment workflows remain consistent.
License
No LICENSE file was present in the inspected repository archive. No open-source license is therefore asserted here. Add a license file and update this section if the project owner chooses to publish one.
<div align="center">Making campus dining smarter
Digital ordering · Intelligent operations · Data-informed decisions

Open QuickBite · Explore the source on GitHub
</div>
