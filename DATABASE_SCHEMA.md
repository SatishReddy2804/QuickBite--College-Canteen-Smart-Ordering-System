# QUICKBITE — DATABASE SCHEMA SPECIFICATION
**Version:** 1.0.0 Commercial Food-Tech Standard  
**Database:** MongoDB Atlas / Mongoose ORM

---

## 1. Schema Invariants & Design Principles

1. **Snapshotting for Historical Integrity:**
   `Orders` never store mutable foreign references alone. Every item snapshot records `itemId`, `name`, `price`, `quantity`, and specific `customizations` at time of order creation. Future price updates or menu removals will NEVER alter completed or historical orders.
2. **Atomic Inventory & Pickup Capacity:**
   Inventory adjustments and pickup slot capacity bookings employ atomic increment/decrement operations (`$inc`) with bounds validation to eliminate race conditions and overselling.
3. **Compound Indexes for Query Performance:**
   High frequency queries such as customer order lookups (`customerId` + `createdAt`), active queue processing (`status` + `priorityScore`), and menu queries (`category` + `isAvailable`) are backed by compound indexes.

---

## 2. Comprehensive Collection Specifications

### 2.1 `User` (`users`)
```typescript
{
  _id: ObjectId,
  name: string,
  email: { type: string, unique: true, index: true },
  passwordHash: string,
  role: 'CUSTOMER' | 'OWNER',
  studentId?: string,
  department?: string,
  phone?: string,
  dietaryPreferences: string[], // e.g. ['VEG', 'EGG_FREE']
  favoriteCategories: ObjectId[], // refs Category
  accountStatus: 'ACTIVE' | 'SUSPENDED',
  createdAt: Date,
  updatedAt: Date
}
```

### 2.2 `Category` (`categories`)
```typescript
{
  _id: ObjectId,
  name: string,
  slug: { type: string, unique: true, index: true },
  icon: string,
  sortOrder: number,
  mealPeriod: 'BREAKFAST' | 'LUNCH' | 'SNACKS' | 'EVENING' | 'ALL_DAY',
  isActive: boolean,
  createdAt: Date,
  updatedAt: Date
}
```

### 2.3 `MenuItem` (`menu_items`)
```typescript
{
  _id: ObjectId,
  name: string,
  description: string,
  category: { type: ObjectId, ref: 'Category', index: true },
  price: number,
  variableCost: number, // Cost of ingredients + prep
  image: string,
  isAvailable: boolean,
  isSoldOut: boolean,
  prepTimeMinutes: number,
  dietary: 'VEG' | 'NON_VEG' | 'VEGAN',
  allergens: string[],
  isSpecialToday: boolean,
  discountPercent: number,
  version: number, // Incremented on each update for optimistic locking
  isArchived: boolean,
  createdAt: Date,
  updatedAt: Date
}
```

### 2.4 `Order` (`orders`)
```typescript
{
  _id: ObjectId,
  orderNumber: { type: string, unique: true, index: true }, // e.g. QB-20261109-001
  token: { type: string, index: true }, // e.g. "T-42"
  customer: {
    userId: { type: ObjectId, ref: 'User', index: true },
    name: string,
    email: string,
    phone?: string,
    studentId?: string
  },
  items: [{
    menuItemId: { type: ObjectId, ref: 'MenuItem' },
    name: string,
    unitPrice: number,
    quantity: number,
    itemSubtotal: number,
    customization?: string
  }],
  subtotal: number,
  discount: number,
  tax: number,
  totalAmount: number,
  status: 'PLACED' | 'CONFIRMED' | 'PREPARING' | 'READY' | 'COMPLETED' | 'CANCELLED',
  paymentStatus: 'UNPAID' | 'PAID' | 'PENDING' | 'FAILED' | 'REFUNDED',
  pickupPreference: 'ASAP' | 'SCHEDULED',
  pickupSlot?: {
    startTime: string,
    endTime: string,
    slotWindow: string
  },
  kitchenPriorityScore: number, // Calculated dynamically by Queue Engine
  queuePosition?: number,
  estimatedReadyTime: Date,
  actualStartTime?: Date,
  actualReadyTime?: Date,
  completedAt?: Date,
  cancellationReason?: string,
  qrCodeToken: string,
  createdAt: Date,
  updatedAt: Date
}
```

### 2.5 `Payment` (`payments`)
```typescript
{
  _id: ObjectId,
  orderId: { type: ObjectId, ref: 'Order', unique: true, index: true },
  customerId: { type: ObjectId, ref: 'User', index: true },
  gateway: 'RAZORPAY' | 'DEV_SIMULATOR' | 'OFFLINE_COUNTER',
  gatewayOrderId?: string,
  gatewayPaymentId?: string,
  signature?: string,
  amount: number,
  currency: string, // e.g. 'INR'
  status: 'PENDING' | 'SUCCESS' | 'FAILED' | 'REFUNDED',
  verifiedAt?: Date,
  isSimulated: boolean,
  createdAt: Date
}
```

### 2.6 `Inventory` (`inventory`)
```typescript
{
  _id: ObjectId,
  name: string, // e.g. 'Burger Patty', 'Amul Cheese Slice'
  category: string, // 'DAIRY', 'VEGETABLES', 'BAKERY', 'CONDIMENTS'
  availableQty: number,
  reservedQty: number,
  unit: 'KG' | 'GRAMS' | 'LITERS' | 'ML' | 'PIECES' | 'PACKS',
  costPerUnit: number,
  reorderThreshold: number,
  supplierInfo?: string,
  lastRestockedAt?: Date,
  createdAt: Date,
  updatedAt: Date
}
```

### 2.7 `Recipe` (`recipes`)
```typescript
{
  _id: ObjectId,
  menuItemId: { type: ObjectId, ref: 'MenuItem', unique: true, index: true },
  ingredients: [{
    ingredientId: { type: ObjectId, ref: 'Inventory' },
    name: string,
    requiredQty: number,
    unit: string
  }],
  updatedAt: Date
}
```

### 2.8 `PickupSlot` (`pickup_slots`)
```typescript
{
  _id: ObjectId,
  date: string, // YYYY-MM-DD
  startTime: string, // HH:MM
  endTime: string, // HH:MM
  windowLabel: string, // e.g. "12:00 - 12:15"
  maxCapacity: number,
  reservedCount: number,
  status: 'AVAILABLE' | 'LIMITED' | 'FULL',
  createdAt: Date
}
```

### 2.9 `PreparationSuggestion` (`preparation_suggestions`)
```typescript
{
  _id: ObjectId,
  date: string,
  mealPeriod: 'BREAKFAST' | 'LUNCH' | 'SNACKS' | 'EVENING',
  menuItemId: { type: ObjectId, ref: 'MenuItem' },
  name: string,
  forecastedDemand: number,
  confirmedOrders: number,
  currentStock: number,
  recommendedPrepQty: number,
  sellingPrice: number,
  variableCost: number,
  grossContribution: number,
  confidenceLabel: 'HIGH' | 'MEDIUM' | 'BASELINE',
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'PREPARED',
  createdAt: Date
}
```

### 2.10 `WasteRecord` (`waste_records`)
```typescript
{
  _id: ObjectId,
  date: string,
  mealPeriod: string,
  menuItemId?: { type: ObjectId, ref: 'MenuItem' },
  itemName: string,
  preparedQty: number,
  soldQty: number,
  wastedQty: number,
  reason: 'EXPIRED' | 'OVERCOOKED' | 'DROPPED' | 'UNSOLD_END_OF_DAY',
  estimatedCost: number,
  createdAt: Date
}
```

### 2.11 `AuditLog` (`audit_logs`)
```typescript
{
  _id: ObjectId,
  actorId: ObjectId,
  actorRole: 'CUSTOMER' | 'OWNER' | 'SYSTEM',
  action: string,
  entity: string,
  entityId?: string,
  details: Record<string, any>,
  ipAddress?: string,
  createdAt: Date
}
```
