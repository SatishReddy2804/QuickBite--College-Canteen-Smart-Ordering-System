export interface User {
  id: string;
  name: string;
  email: string;
  role: 'CUSTOMER' | 'OWNER';
  studentId?: string;
  department?: string;
  phone?: string;
  dietaryPreferences?: string[];
}

export interface Category {
  _id: string;
  name: string;
  slug: string;
  icon: string;
  sortOrder: number;
  mealPeriod: 'BREAKFAST' | 'LUNCH' | 'SNACKS' | 'EVENING' | 'ALL_DAY';
  isActive: boolean;
}

export interface MenuItem {
  _id: string;
  name: string;
  description: string;
  category: Category | string;
  price: number;
  variableCost: number;
  image: string;
  isAvailable: boolean;
  isSoldOut: boolean;
  prepTimeMinutes: number;
  dietary: 'VEG' | 'NON_VEG' | 'VEGAN';
  allergens?: string[];
  isSpecialToday: boolean;
  discountPercent: number;
  version: number;
  isArchived: boolean;
}

export interface CartItem {
  menuItem: MenuItem;
  quantity: number;
  customization?: string;
}

export interface OrderItem {
  menuItemId: string;
  name: string;
  unitPrice: number;
  quantity: number;
  itemSubtotal: number;
  customization?: string;
}

export interface Order {
  _id: string;
  orderNumber: string;
  token: string;
  customer: {
    userId: string;
    name: string;
    email: string;
    phone?: string;
    studentId?: string;
  };
  items: OrderItem[];
  subtotal: number;
  discount: number;
  tax: number;
  totalAmount: number;
  status: 'PLACED' | 'CONFIRMED' | 'PREPARING' | 'READY' | 'COMPLETED' | 'CANCELLED';
  paymentStatus: 'UNPAID' | 'PAID' | 'PENDING' | 'FAILED' | 'REFUNDED';
  pickupPreference: 'ASAP' | 'SCHEDULED';
  pickupSlot?: {
    startTime: string;
    endTime: string;
    slotWindow: string;
  };
  kitchenPriorityScore: number;
  queuePosition?: number;
  estimatedReadyTime: string;
  actualStartTime?: string;
  actualReadyTime?: string;
  completedAt?: string;
  qrCodeToken: string;
  createdAt: string;
}

export interface PickupSlot {
  _id: string;
  date: string;
  startTime: string;
  endTime: string;
  windowLabel: string;
  maxCapacity: number;
  reservedCount: number;
  status: 'AVAILABLE' | 'LIMITED' | 'FULL';
}

export interface InventoryItem {
  _id: string;
  name: string;
  category: string;
  availableQty: number;
  reservedQty: number;
  unit: string;
  costPerUnit: number;
  reorderThreshold: number;
  supplierInfo?: string;
  lastRestockedAt?: string;
}

export interface PreparationSuggestionItem {
  menuItemId: string;
  name: string;
  price: number;
  variableCost: number;
  grossContribution: number;
  expectedDemand: number;
  currentStock: number;
  recommendedPreparation: number;
  confidence: string;
  recommendationAction: string;
}
