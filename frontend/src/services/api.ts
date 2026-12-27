export const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';

const getHeaders = (token?: string | null, extra?: Record<string, string>) => {
  const authToken = token || localStorage.getItem('quickbite_token');
  return {
    'Content-Type': 'application/json',
    ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    ...(extra || {}),
  };
};

let refreshPromise: Promise<string | null> | null = null;

const tryRefreshToken = async (): Promise<string | null> => {
  const rt = localStorage.getItem('quickbite_refresh_token');
  if (!rt) return null;

  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    try {
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: rt }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (data.success && data.token) {
        localStorage.setItem('quickbite_token', data.token);
        if (data.refreshToken) {
          localStorage.setItem('quickbite_refresh_token', data.refreshToken);
        }
        return data.token as string;
      }
      return null;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
};

const apiFetch = async (path: string, init: RequestInit = {}, extraHeaders?: Record<string, string>): Promise<any> => {
  let res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: getHeaders(undefined, extraHeaders),
  });

  if (res.status === 401 && !path.startsWith('/auth/login') && !path.startsWith('/auth/refresh')) {
    const nextToken = await tryRefreshToken();
    if (nextToken) {
      res = await fetch(`${API_BASE}${path}`, {
        ...init,
        headers: getHeaders(nextToken, extraHeaders),
      });
    }
  }

  return res.json();
};

export const api = {
  // Auth
  register: async (data: any) =>
    apiFetch('/auth/register', { method: 'POST', body: JSON.stringify(data) }),

  login: async (data: any) =>
    apiFetch('/auth/login', { method: 'POST', body: JSON.stringify(data) }),

  getMe: async () => apiFetch('/auth/me'),

  logout: async (refreshToken?: string | null) =>
    apiFetch('/auth/logout', { method: 'POST', body: JSON.stringify({ refreshToken }) }),

  getFavorites: async () => apiFetch('/auth/favorites'),

  toggleFavorite: async (menuItemId: string) =>
    apiFetch(`/auth/favorites/${menuItemId}`, { method: 'POST' }),

  // Canteen Operating Status
  getCanteenStatus: async () => apiFetch('/settings/canteen'),

  updateCanteenStatus: async (data: any) =>
    apiFetch('/settings/canteen', { method: 'PUT', body: JSON.stringify(data) }),

  // Menu
  getMenuItems: async (params?: Record<string, string>) => {
    const query = params ? new URLSearchParams(params).toString() : '';
    return apiFetch(`/menu${query ? `?${query}` : ''}`);
  },

  getCategories: async () => apiFetch('/menu/categories'),

  createMenuItem: async (data: any) =>
    apiFetch('/menu', { method: 'POST', body: JSON.stringify(data) }),

  updateMenuItem: async (id: string, data: any) =>
    apiFetch(`/menu/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

  updateAvailability: async (id: string, data: { isAvailable?: boolean; isSoldOut?: boolean }) =>
    apiFetch(`/menu/${id}/availability`, { method: 'PATCH', body: JSON.stringify(data) }),

  deleteMenuItem: async (id: string) =>
    apiFetch(`/menu/${id}`, { method: 'DELETE' }),

  // Orders
  createOrder: async (data: any, idempotencyKey?: string) =>
    apiFetch(
      '/orders',
      { method: 'POST', body: JSON.stringify({ ...data, idempotencyKey }) },
      idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined
    ),

  getMyOrders: async () => apiFetch('/orders/my'),

  getOrderById: async (id: string) => apiFetch(`/orders/${id}`),

  cancelOrder: async (id: string, reason?: string) =>
    apiFetch(`/orders/${id}/cancel`, { method: 'POST', body: JSON.stringify({ reason }) }),

  getOwnerOrders: async (params?: Record<string, string>) => {
    const query = params ? new URLSearchParams(params).toString() : '';
    return apiFetch(`/orders/owner/all${query ? `?${query}` : ''}`);
  },

  updateOrderStatus: async (id: string, status: string, note?: string) =>
    apiFetch(`/orders/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status, note }) }),

  verifyPickupQR: async (data: { qrToken?: string; token?: string }) =>
    apiFetch('/orders/verify-pickup', { method: 'POST', body: JSON.stringify(data) }),

  // Pickup Slots
  getPickupSlots: async (date?: string) =>
    apiFetch(`/pickup/slots${date ? `?date=${date}` : ''}`),

  // Payments
  createPaymentOrder: async (orderId: string) =>
    apiFetch('/payments/create-order', { method: 'POST', body: JSON.stringify({ orderId }) }),

  verifyPayment: async (data: any) =>
    apiFetch('/payments/verify', { method: 'POST', body: JSON.stringify(data) }),

  syncPaymentStatus: async (orderId: string) =>
    apiFetch('/payments/sync-status', { method: 'POST', body: JSON.stringify({ orderId }) }),

  markPaymentFailed: async (
    orderId: string,
    reason: string,
    dismissed = false,
    diagnostics?: Record<string, any>
  ) =>
    apiFetch('/payments/mark-failed', {
      method: 'POST',
      body: JSON.stringify({ orderId, reason, dismissed, diagnostics }),
    }),

  payAtCounter: async (orderId: string) =>
    apiFetch('/payments/pay-at-counter', { method: 'POST', body: JSON.stringify({ orderId }) }),

  simulatePayment: async (orderId: string) =>
    apiFetch('/payments/simulate-success', { method: 'POST', body: JSON.stringify({ orderId }) }),

  getOrderPaymentDetails: async (orderId: string) =>
    apiFetch(`/payments/order/${orderId}`),

  getOwnerPayments: async (params?: Record<string, string>) => {
    const query = params ? new URLSearchParams(params).toString() : '';
    return apiFetch(`/payments/owner/list${query ? `?${query}` : ''}`);
  },

  initiateRefund: async (paymentId: string, reason?: string) =>
    apiFetch(`/payments/${paymentId}/refund`, { method: 'POST', body: JSON.stringify({ reason }) }),

  // Kitchen & Queue
  getKdsFeed: async () => apiFetch('/kitchen/kds'),

  getIntelligentQueue: async () => apiFetch('/kitchen/queue'),

  overrideQueuePriority: async (orderId: string, priorityScore: number, reason: string) =>
    apiFetch(`/kitchen/queue/${orderId}/override`, {
      method: 'PATCH',
      body: JSON.stringify({ priorityScore, reason }),
    }),

  // Inventory & Recipes
  getInventory: async () => apiFetch('/inventory'),

  createInventory: async (data: any) =>
    apiFetch('/inventory', { method: 'POST', body: JSON.stringify(data) }),

  updateInventory: async (id: string, data: any) =>
    apiFetch(`/inventory/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

  getInventoryMovements: async (params?: Record<string, string>) => {
    const query = params ? new URLSearchParams(params).toString() : '';
    return apiFetch(`/inventory/movements${query ? `?${query}` : ''}`);
  },

  getReorderSuggestions: async () => apiFetch('/inventory/reorder-suggestions'),

  getRecipes: async () => apiFetch('/inventory/recipes'),

  saveRecipe: async (data: {
    menuItemId: string;
    ingredients: Array<{ ingredientId: string; requiredQty: number }>;
  }) => apiFetch('/inventory/recipes', { method: 'POST', body: JSON.stringify(data) }),

  deleteRecipe: async (id: string) =>
    apiFetch(`/inventory/recipes/${id}`, { method: 'DELETE' }),

  getWasteRecords: async () => apiFetch('/inventory/waste'),

  logWasteRecord: async (data: any) =>
    apiFetch('/inventory/waste', { method: 'POST', body: JSON.stringify(data) }),

  getYourTargetForecast: async () => apiFetch('/inventory/your-target'),

  // Reviews
  getRatingsSummary: async () => apiFetch('/reviews/summary'),

  getMenuReviews: async (menuItemId: string) => apiFetch(`/reviews/menu/${menuItemId}`),

  getEligibleOrdersForItemReview: async (menuItemId: string) =>
    apiFetch(`/reviews/eligible-orders/${menuItemId}`),

  submitReview: async (data: { orderId: string; menuItemId: string; rating: number; comment?: string }) =>
    apiFetch('/reviews', { method: 'POST', body: JSON.stringify(data) }),

  submitOrderFeedback: async (data: {
    orderId: string;
    overallRating: number;
    foodQualityRating: number;
    tasteRating: number;
    packagingRating: number;
    pickupExperienceRating: number;
    comment?: string;
    suggestions?: string;
  }) => apiFetch('/reviews/order', { method: 'POST', body: JSON.stringify(data) }),

  updateOrderFeedback: async (
    orderId: string,
    data: {
      overallRating: number;
      foodQualityRating: number;
      tasteRating: number;
      packagingRating: number;
      pickupExperienceRating: number;
      comment?: string;
      suggestions?: string;
    }
  ) => apiFetch(`/reviews/order/${orderId}`, { method: 'PUT', body: JSON.stringify(data) }),

  getMyOrderFeedback: async () => apiFetch('/reviews/order/my'),

  getOrderFeedbackByOrder: async (orderId: string) => apiFetch(`/reviews/order/${orderId}`),

  getOwnerOrderFeedback: async (params?: Record<string, string>) => {
    const query = params ? new URLSearchParams(params).toString() : '';
    return apiFetch(`/reviews/owner/feedback${query ? `?${query}` : ''}`);
  },

  getOwnerItemReviews: async (params?: Record<string, string>) => {
    const query = params ? new URLSearchParams(params).toString() : '';
    return apiFetch(`/reviews/owner/item-reviews${query ? `?${query}` : ''}`);
  },

  // Intelligence, Analytics & Audit
  getOverview: async () => apiFetch('/analytics/overview'),

  getRecommendations: async () => apiFetch('/analytics/recommendations'),

  getPlanner: async () => apiFetch('/analytics/planner'),

  updatePlannerAction: async (data: {
    menuItemId: string;
    mealPeriod: 'BREAKFAST' | 'LUNCH' | 'SNACKS' | 'EVENING';
    action: 'APPROVED' | 'MODIFIED' | 'REJECTED' | 'PREPARED';
    actualPreparedQty?: number;
    ownerNotes?: string;
  }) => apiFetch('/analytics/planner/action', { method: 'POST', body: JSON.stringify(data) }),

  getForecasting: async () => apiFetch('/analytics/forecasting'),

  getProfitability: async () => apiFetch('/analytics/profitability'),

  getSalesReports: async (params?: Record<string, string>) => {
    const query = params ? new URLSearchParams(params).toString() : '';
    return apiFetch(`/analytics/reports/sales${query ? `?${query}` : ''}`);
  },

  downloadSalesCsv: async (startDate?: string, endDate?: string) => {
    const params = new URLSearchParams({ format: 'csv' });
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);
    const res = await fetch(`${API_BASE}/analytics/reports/sales?${params.toString()}`, {
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error('Failed to export CSV');
    return res.text();
  },

  getAuditLogs: async (params?: Record<string, string>) => {
    const query = params ? new URLSearchParams(params).toString() : '';
    return apiFetch(`/analytics/audit-logs${query ? `?${query}` : ''}`);
  },
};
