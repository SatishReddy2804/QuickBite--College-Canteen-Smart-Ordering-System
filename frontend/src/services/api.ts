const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';

const getHeaders = (token?: string | null) => {
  const authToken = token || localStorage.getItem('quickbite_token');
  return {
    'Content-Type': 'application/json',
    ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
  };
};

export const api = {
  // Auth
  register: async (data: any) => {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
    return res.json();
  },

  login: async (data: any) => {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
    return res.json();
  },

  getMe: async () => {
    const res = await fetch(`${API_BASE}/auth/me`, {
      headers: getHeaders(),
    });
    return res.json();
  },

  // Menu
  getMenuItems: async (params?: Record<string, string>) => {
    const query = new URLSearchParams(params).toString();
    const res = await fetch(`${API_BASE}/menu${query ? `?${query}` : ''}`, {
      headers: getHeaders(),
    });
    return res.json();
  },

  getCategories: async () => {
    const res = await fetch(`${API_BASE}/menu/categories`, {
      headers: getHeaders(),
    });
    return res.json();
  },

  createMenuItem: async (data: any) => {
    const res = await fetch(`${API_BASE}/menu`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
    return res.json();
  },

  updateMenuItem: async (id: string, data: any) => {
    const res = await fetch(`${API_BASE}/menu/${id}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
    return res.json();
  },

  updateAvailability: async (id: string, data: { isAvailable?: boolean; isSoldOut?: boolean }) => {
    const res = await fetch(`${API_BASE}/menu/${id}/availability`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
    return res.json();
  },

  deleteMenuItem: async (id: string) => {
    const res = await fetch(`${API_BASE}/menu/${id}`, {
      method: 'DELETE',
      headers: getHeaders(),
    });
    return res.json();
  },

  // Orders
  createOrder: async (data: any) => {
    const res = await fetch(`${API_BASE}/orders`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
    return res.json();
  },

  getMyOrders: async () => {
    const res = await fetch(`${API_BASE}/orders/my`, {
      headers: getHeaders(),
    });
    return res.json();
  },

  getOrderById: async (id: string) => {
    const res = await fetch(`${API_BASE}/orders/${id}`, {
      headers: getHeaders(),
    });
    return res.json();
  },

  getOwnerOrders: async (params?: Record<string, string>) => {
    const query = new URLSearchParams(params).toString();
    const res = await fetch(`${API_BASE}/orders/owner/all${query ? `?${query}` : ''}`, {
      headers: getHeaders(),
    });
    return res.json();
  },

  updateOrderStatus: async (id: string, status: string) => {
    const res = await fetch(`${API_BASE}/orders/${id}/status`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify({ status }),
    });
    return res.json();
  },

  verifyPickupQR: async (data: { qrToken?: string; token?: string }) => {
    const res = await fetch(`${API_BASE}/orders/verify-pickup`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
    return res.json();
  },

  // Pickup Slots
  getPickupSlots: async (date?: string) => {
    const res = await fetch(`${API_BASE}/pickup/slots${date ? `?date=${date}` : ''}`, {
      headers: getHeaders(),
    });
    return res.json();
  },

  // Payments
  createPaymentOrder: async (orderId: string) => {
    const res = await fetch(`${API_BASE}/payments/create-order`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ orderId }),
    });
    return res.json();
  },

  verifyPayment: async (data: any) => {
    const res = await fetch(`${API_BASE}/payments/verify`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
    return res.json();
  },

  simulatePayment: async (orderId: string) => {
    const res = await fetch(`${API_BASE}/payments/simulate-success`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ orderId }),
    });
    return res.json();
  },

  // Kitchen & Queue
  getKdsFeed: async () => {
    const res = await fetch(`${API_BASE}/kitchen/kds`, {
      headers: getHeaders(),
    });
    return res.json();
  },

  getIntelligentQueue: async () => {
    const res = await fetch(`${API_BASE}/kitchen/queue`, {
      headers: getHeaders(),
    });
    return res.json();
  },

  // Inventory & Recipes
  getInventory: async () => {
    const res = await fetch(`${API_BASE}/inventory`, {
      headers: getHeaders(),
    });
    return res.json();
  },

  createInventory: async (data: any) => {
    const res = await fetch(`${API_BASE}/inventory`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
    return res.json();
  },

  updateInventory: async (id: string, data: any) => {
    const res = await fetch(`${API_BASE}/inventory/${id}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
    return res.json();
  },

  getRecipes: async () => {
    const res = await fetch(`${API_BASE}/inventory/recipes`, {
      headers: getHeaders(),
    });
    return res.json();
  },

  getWasteRecords: async () => {
    const res = await fetch(`${API_BASE}/inventory/waste`, {
      headers: getHeaders(),
    });
    return res.json();
  },

  logWasteRecord: async (data: any) => {
    const res = await fetch(`${API_BASE}/inventory/waste`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
    return res.json();
  },

  // Intelligence & Analytics
  getOverview: async () => {
    const res = await fetch(`${API_BASE}/analytics/overview`, {
      headers: getHeaders(),
    });
    return res.json();
  },

  getRecommendations: async () => {
    const res = await fetch(`${API_BASE}/analytics/recommendations`, {
      headers: getHeaders(),
    });
    return res.json();
  },

  getPlanner: async () => {
    const res = await fetch(`${API_BASE}/analytics/planner`, {
      headers: getHeaders(),
    });
    return res.json();
  },

  getForecasting: async () => {
    const res = await fetch(`${API_BASE}/analytics/forecasting`, {
      headers: getHeaders(),
    });
    return res.json();
  },

  getProfitability: async () => {
    const res = await fetch(`${API_BASE}/analytics/profitability`, {
      headers: getHeaders(),
    });
    return res.json();
  },

  getSalesReports: async () => {
    const res = await fetch(`${API_BASE}/analytics/reports/sales`, {
      headers: getHeaders(),
    });
    return res.json();
  },
};
