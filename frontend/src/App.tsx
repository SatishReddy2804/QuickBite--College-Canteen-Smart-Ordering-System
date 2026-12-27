import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext.js';
import { CartProvider } from './contexts/CartContext.js';
import { SocketProvider } from './contexts/SocketContext.js';

// Layouts
import { Navbar } from './components/layout/Navbar.js';
import { Footer } from './components/layout/Footer.js';
import { OwnerLayout } from './pages/owner/OwnerLayout.js';

// Customer Pages
import { LandingPage } from './pages/customer/LandingPage.js';
import { CartPage } from './pages/customer/CartPage.js';
import { OrderTrackingPage } from './pages/customer/OrderTrackingPage.js';
import { MyOrdersPage } from './pages/customer/MyOrdersPage.js';
import { MyFeedbackPage } from './pages/customer/MyFeedbackPage.js';

// Auth Pages
import { LoginPage } from './pages/auth/LoginPage.js';
import { RegisterPage } from './pages/auth/RegisterPage.js';

// Owner Pages
import { DashboardPage } from './pages/owner/DashboardPage.js';
import { LiveOrdersPage } from './pages/owner/LiveOrdersPage.js';
import { KdsPage } from './pages/owner/KdsPage.js';
import { IntelligentQueuePage } from './pages/owner/IntelligentQueuePage.js';
import { MenuManagementPage } from './pages/owner/MenuManagementPage.js';
import { InventoryPage } from './pages/owner/InventoryPage.js';
import { AiPlannerPage } from './pages/owner/AiPlannerPage.js';
import { ForecastingPage } from './pages/owner/ForecastingPage.js';
import { ProfitabilityPage } from './pages/owner/ProfitabilityPage.js';
import { FoodWastePage } from './pages/owner/FoodWastePage.js';
import { PaymentsPage } from './pages/owner/PaymentsPage.js';
import { AuditLogsPage } from './pages/owner/AuditLogsPage.js';
import { SettingsPage } from './pages/owner/SettingsPage.js';
import { SalesReportsPage } from './pages/owner/SalesReportsPage.js';
import { FeedbackPage } from './pages/owner/FeedbackPage.js';

// Customer Layout wrapper with Navbar & Footer
const CustomerLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="flex flex-col min-h-screen">
    <Navbar />
    <main className="flex-1">{children}</main>
    <Footer />
  </div>
);

// Protected Owner Route Wrapper
const ProtectedOwnerRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isOwner, loading } = useAuth();
  if (loading) return null;
  if (!isOwner) {
    return <Navigate to="/login?redirect=/owner/dashboard" replace />;
  }
  return <>{children}</>;
};

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <SocketProvider>
          <CartProvider>
            <Routes>
              {/* Customer Portal Routes */}
              <Route
                path="/"
                element={
                  <CustomerLayout>
                    <LandingPage />
                  </CustomerLayout>
                }
              />
              <Route
                path="/cart"
                element={
                  <CustomerLayout>
                    <CartPage />
                  </CustomerLayout>
                }
              />
              <Route
                path="/orders"
                element={
                  <CustomerLayout>
                    <MyOrdersPage />
                  </CustomerLayout>
                }
              />
              <Route
                path="/orders/:id"
                element={
                  <CustomerLayout>
                    <OrderTrackingPage />
                  </CustomerLayout>
                }
              />
              <Route
                path="/feedback"
                element={
                  <CustomerLayout>
                    <MyFeedbackPage />
                  </CustomerLayout>
                }
              />

              {/* Authentication */}
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />

              {/* Owner Portal Routes (Integrated Dashboard & Operations) */}
              <Route
                path="/owner"
                element={
                  <ProtectedOwnerRoute>
                    <OwnerLayout />
                  </ProtectedOwnerRoute>
                }
              >
                <Route index element={<Navigate to="/owner/dashboard" replace />} />
                <Route path="dashboard" element={<DashboardPage />} />
                <Route path="orders" element={<LiveOrdersPage />} />
                <Route path="kds" element={<KdsPage />} />
                <Route path="queue" element={<IntelligentQueuePage />} />
                <Route path="menu" element={<MenuManagementPage />} />
                <Route path="inventory" element={<InventoryPage />} />
                <Route path="planner" element={<AiPlannerPage />} />
                <Route path="forecasting" element={<ForecastingPage />} />
                <Route path="profitability" element={<ProfitabilityPage />} />
                <Route path="waste" element={<FoodWastePage />} />
                <Route path="payments" element={<PaymentsPage />} />
                <Route path="audit-logs" element={<AuditLogsPage />} />
                <Route path="settings" element={<SettingsPage />} />
                <Route path="sales-reports" element={<SalesReportsPage />} />
                <Route path="feedback" element={<FeedbackPage />} />
              </Route>

              {/* Catch-all fallback */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </CartProvider>
        </SocketProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
