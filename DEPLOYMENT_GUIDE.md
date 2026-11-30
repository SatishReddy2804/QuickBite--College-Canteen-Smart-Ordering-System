# QUICKBITE — COMPREHENSIVE DEPLOYMENT GUIDE
**Platforms:** Netlify (Frontend) | Render (Node.js Backend & Python ML Service) | MongoDB Atlas | Docker

---

## 1. Required Accounts & Prerequisites
1. **GitHub Account:** Host repository `SatishReddy2804/QuickBite--College-Canteen-Smart-Ordering-System`.
2. **MongoDB Atlas Account:** Provision a free M0 cluster with Network Access allowing `0.0.0.0/0` (for Render dynamic IPs).
3. **Render Account:** For hosting the Dockerized Node.js Backend (`backend/`) and Dockerized Python FastAPI ML Service (`ml-service/`).
4. **Netlify Account:** For hosting the React/Vite SPA frontend (`frontend/`).
5. **Razorpay Account:** Switch to Test Mode to retrieve `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`. (Optional: Local Dev Payment Simulator runs automatically without keys).

---

## 2. Local Docker Compose Startup (Recommended)
To launch the entire multi-container infrastructure (MongoDB + Python ML + Node.js Backend) in a single command:

```bash
# Build and start containers
docker compose up --build

# Run in detached mode
docker compose up -d --build

# Follow container logs
docker compose logs -f

# Stop and tear down containers
docker compose down
```

Then run the React frontend locally:
```bash
cd frontend
npm install
npm run dev
```

---

## 3. Manual Local Development Startup (Without Docker)
1. **Database Seeding:**
   Ensure MongoDB is running (`mongodb://127.0.0.1:27017/quickbite` or Atlas URI in `backend/.env`), then run:
   ```bash
   cd backend
   npm install
   npm run seed
   ```
   This seeds:
   - **Owner Account:** `owner@quickbite.com` / `QuickBiteAdmin2026!`
   - **Student Demo Account:** `rohit@campus.edu` / `Student123!`
   - Campus categories, menu items, ingredients, recipes, pickup slots, and sample orders.

2. **Start Node.js Backend (Port 5000):**
   ```bash
   cd backend
   npm run dev
   ```

3. **Start Python FastAPI ML Service (Port 8000):**
   ```bash
   cd ml-service
   pip install -r requirements.txt
   uvicorn main:app --host 0.0.0.0 --port 8000 --reload
   ```

4. **Start React Frontend (Port 5173):**
   ```bash
   cd frontend
   npm install
   npm run dev
   ```

---

## 4. Production Deployment on Render (Backend & ML Service)

You can deploy both services simultaneously using the included `render.yaml` Blueprint or manually as two Web Services:

### Service A: Python ML Engine (`quickbite-ml-service`)
- **Runtime:** Docker
- **Root Directory:** `ml-service`
- **Dockerfile Path:** `./Dockerfile`
- **Health Check Path:** `/health`

### Service B: Node.js Backend (`quickbite-backend`)
- **Runtime:** Docker
- **Root Directory:** `backend`
- **Dockerfile Path:** `./Dockerfile`
- **Health Check Path:** `/health`
- **Environment Variables:**
  - `NODE_ENV=production`
  - `MONGODB_URI=<your_mongodb_atlas_connection_string>`
  - `JWT_ACCESS_SECRET=<random_64_char_secret>`
  - `JWT_REFRESH_SECRET=<random_64_char_secret>`
  - `ML_SERVICE_URL=https://<your-render-ml-service>.onrender.com`
  - `CORS_ORIGIN=https://<your-netlify-site>.netlify.app`
  - `RAZORPAY_KEY_ID=<rzp_test_key>`
  - `RAZORPAY_KEY_SECRET=<rzp_test_secret>`

---

## 5. Production Deployment on Netlify (Frontend)

Netlify automatically reads the included `netlify.toml` configuration:
- **Base Directory:** `frontend`
- **Build Command:** `npm ci && npm run build`
- **Publish Directory:** `dist`
- **SPA Redirect Rule:** `/* -> /index.html (200)`

### Netlify Environment Variables
Add these in **Site configuration -> Environment variables**:
- `VITE_API_URL=https://<your-render-backend>.onrender.com/api/v1`
- `VITE_SOCKET_URL=https://<your-render-backend>.onrender.com`
- `VITE_RAZORPAY_KEY_ID=<rzp_test_key>`

---

## 6. Post-Deployment Smoke Verification
1. Verify Python ML service: `GET https://<ml-service>.onrender.com/health` returns `200 OK`.
2. Verify Node.js backend: `GET https://<backend>.onrender.com/health` returns `200 OK`.
3. Open Netlify URL, click **Sign In -> One-Click Demo Credentials -> Owner Demo**, verify dashboard loads live KPIs and WebSocket connects.
4. Open a second browser tab as a customer, toggle an item "Sold Out" in the Owner Portal Menu Management, and observe it immediately mark "Sold Out" in the Customer view without page refresh!
