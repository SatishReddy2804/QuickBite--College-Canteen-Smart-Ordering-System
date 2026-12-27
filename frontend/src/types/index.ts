export interface User {
  id: string;
  name: string;
  email: string;
  role: 'CUSTOMER' | 'OWNER';
  studentId?: string;
  department?: string;
  phone?: string;
  dietaryPreferences?: string[];
  favoriteMenuItems?: string[];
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
  inventoryTrackingMode?: 'RECIPE_BASED' | 'DIRECT_STOCK';
  directStockQuantity?: number;
  sellableStock?: number | null;
  stockStatus?: 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK';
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
  variableCostSnapshot?: number;
  quantity: number;
  itemSubtotal: number;
  customization?: string;
}

export type OrderPaymentStatus =
  | 'UNPAID'
  | 'PAY_AT_COUNTER'
  | 'PENDING'
  | 'PAID'
  | 'FAILED'
  | 'REFUND_PENDING'
  | 'REFUNDED';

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
  paymentStatus: OrderPaymentStatus;
  paymentMethod?: 'RAZORPAY' | 'DEV_SIMULATOR' | 'PAY_AT_COUNTER';
  gatewayOrderId?: string;
  gatewayPaymentId?: string;
  pickupPreference: 'ASAP' | 'SCHEDULED';
  pickupSlot?: {
    date?: string;
    startTime: string;
    endTime: string;
    slotWindow: string;
  };
  specialInstructions?: string;
  kitchenPriorityScore: number;
  priorityOverridden?: boolean;
  priorityOverrideReason?: string;
  queuePosition?: number;
  estimatedReadyTime: string;
  actualStartTime?: string;
  actualReadyTime?: string;
  completedAt?: string;
  cancelledAt?: string;
  cancellationReason?: string;
  qrCodeToken: string;
  qrUsed?: boolean;
  pickupVerifiedAt?: string;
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
  remainingCapacity?: number;
  isExpired?: boolean;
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
  targetStockLevel?: number;
  supplierInfo?: string;
  expiryDate?: string;
  stockStatus?: 'IN_STOCK' | 'LOW_STOCK' | 'CRITICAL_STOCK' | 'OUT_OF_STOCK';
  totalStockValue?: number;
  lastRestockedAt?: string;
}

export interface CanteenSettings {
  canteenName: string;
  isOpen: boolean;
  effectivelyOpen: boolean;
  withinOperatingHours: boolean;
  closureMessage: string;
  scheduleEnabled: boolean;
  openTime: string;
  closeTime: string;
  allowScheduledWhenClosed: boolean;
  kitchenCapacity: number;
  updatedAt?: string;
}

export interface PaymentRecord {
  _id: string;
  orderId: string;
  orderNumber: string;
  customerId: {
    _id: string;
    name: string;
    email: string;
    studentId?: string;
  } | string;
  gateway: 'RAZORPAY' | 'DEV_SIMULATOR' | 'PAY_AT_COUNTER';
  gatewayOrderId?: string;
  gatewayPaymentId?: string;
  method?: string;
  amount: number;
  amountPaise: number;
  currency: string;
  status: 'PENDING' | 'SUCCESS' | 'FAILED' | 'REFUND_PENDING' | 'REFUNDED';
  reconciliationStatus: string;
  verifiedAt?: string;
  failureReason?: string;
  refundId?: string;
  refundAmount?: number;
  refundReason?: string;
  refundedAt?: string;
  isSimulated: boolean;
  createdAt: string;
}

export interface AuditLogEntry {
  _id: string;
  actorId?: { _id: string; name: string; email: string; role: string } | string;
  actorRole: 'CUSTOMER' | 'OWNER' | 'SYSTEM';
  action: string;
  entity: string;
  entityId?: string;
  details: Record<string, any>;
  ipAddress?: string;
  createdAt: string;
}

export interface OrderFeedback {
  _id: string;
  orderId: string | { _id: string; orderNumber: string; totalAmount: number; status: string; items: OrderItem[]; createdAt: string; pickupPreference?: string };
  orderNumber: string;
  customerId: string | { _id: string; name: string; studentId?: string };
  overallRating: number;
  foodQualityRating: number;
  tasteRating: number;
  packagingRating: number;
  pickupExperienceRating: number;
  comment?: string;
  suggestions?: string;
  moderationStatus: 'PUBLISHED' | 'FLAGGED' | 'HIDDEN';
  createdAt: string;
  updatedAt: string;
}
