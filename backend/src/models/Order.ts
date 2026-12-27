import mongoose, { Schema, Document } from 'mongoose';

export interface IOrderItem {
  menuItemId: mongoose.Types.ObjectId;
  name: string;
  unitPrice: number;
  variableCostSnapshot: number;
  quantity: number;
  itemSubtotal: number;
  customization?: string;
}

export interface IOrderStatusHistory {
  status: string;
  changedAt: Date;
  changedBy?: mongoose.Types.ObjectId;
  changedByRole?: string;
  note?: string;
}

export type OrderStatus =
  | 'PLACED'
  | 'CONFIRMED'
  | 'PREPARING'
  | 'READY'
  | 'COMPLETED'
  | 'CANCELLED';

export type OrderPaymentStatus =
  | 'UNPAID'
  | 'PAY_AT_COUNTER'
  | 'PENDING'
  | 'PAID'
  | 'FAILED'
  | 'REFUND_PENDING'
  | 'REFUNDED';

export interface IOrder extends Document {
  orderNumber: string;
  token: string;
  customer: {
    userId: mongoose.Types.ObjectId;
    name: string;
    email: string;
    phone?: string;
    studentId?: string;
  };
  items: IOrderItem[];
  subtotal: number;
  discount: number;
  tax: number;
  totalAmount: number;
  status: OrderStatus;
  paymentStatus: OrderPaymentStatus;
  paymentMethod?: 'RAZORPAY' | 'DEV_SIMULATOR' | 'PAY_AT_COUNTER';
  gatewayOrderId?: string;
  gatewayPaymentId?: string;
  pickupPreference: 'ASAP' | 'SCHEDULED';
  pickupSlotId?: mongoose.Types.ObjectId;
  pickupSlot?: {
    date?: string;
    startTime: string;
    endTime: string;
    slotWindow: string;
  };
  specialInstructions?: string;
  kitchenPriorityScore: number;
  priorityOverridden: boolean;
  priorityOverrideReason?: string;
  queuePosition?: number;
  estimatedReadyTime: Date;
  actualStartTime?: Date;
  actualReadyTime?: Date;
  completedAt?: Date;
  cancelledAt?: Date;
  cancellationReason?: string;
  qrCodeToken: string;
  qrUsed: boolean;
  pickupVerifiedBy?: mongoose.Types.ObjectId;
  pickupVerifiedAt?: Date;
  idempotencyKey?: string;
  inventoryReserved: boolean;
  inventoryConsumed: boolean;
  inventoryReleased: boolean;
  statusHistory: IOrderStatusHistory[];
  createdAt: Date;
  updatedAt: Date;
}

const OrderItemSchema = new Schema<IOrderItem>(
  {
    menuItemId: { type: Schema.Types.ObjectId, ref: 'MenuItem', required: true },
    name: { type: String, required: true },
    unitPrice: { type: Number, required: true },
    variableCostSnapshot: { type: Number, default: 0 },
    quantity: { type: Number, required: true, min: 1 },
    itemSubtotal: { type: Number, required: true },
    customization: { type: String, default: '' },
  },
  { _id: false }
);

const OrderStatusHistorySchema = new Schema<IOrderStatusHistory>(
  {
    status: { type: String, required: true },
    changedAt: { type: Date, default: Date.now },
    changedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    changedByRole: { type: String },
    note: { type: String },
  },
  { _id: false }
);

const OrderSchema = new Schema<IOrder>(
  {
    orderNumber: { type: String, required: true, unique: true, index: true },
    token: { type: String, required: true, index: true },
    customer: {
      userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
      name: { type: String, required: true },
      email: { type: String, required: true },
      phone: { type: String },
      studentId: { type: String },
    },
    items: [OrderItemSchema],
    subtotal: { type: Number, required: true },
    discount: { type: Number, default: 0 },
    tax: { type: Number, default: 0 },
    totalAmount: { type: Number, required: true },
    status: {
      type: String,
      enum: ['PLACED', 'CONFIRMED', 'PREPARING', 'READY', 'COMPLETED', 'CANCELLED'],
      default: 'PLACED',
      index: true,
    },
    paymentStatus: {
      type: String,
      enum: ['UNPAID', 'PAY_AT_COUNTER', 'PENDING', 'PAID', 'FAILED', 'REFUND_PENDING', 'REFUNDED'],
      default: 'UNPAID',
      index: true,
    },
    paymentMethod: {
      type: String,
      enum: ['RAZORPAY', 'DEV_SIMULATOR', 'PAY_AT_COUNTER'],
    },
    gatewayOrderId: { type: String },
    gatewayPaymentId: { type: String },
    pickupPreference: {
      type: String,
      enum: ['ASAP', 'SCHEDULED'],
      default: 'ASAP',
    },
    pickupSlotId: { type: Schema.Types.ObjectId, ref: 'PickupSlot' },
    pickupSlot: {
      date: String,
      startTime: String,
      endTime: String,
      slotWindow: String,
    },
    specialInstructions: { type: String, default: '', maxlength: 500 },
    kitchenPriorityScore: { type: Number, default: 0, index: true },
    priorityOverridden: { type: Boolean, default: false },
    priorityOverrideReason: { type: String },
    queuePosition: { type: Number },
    estimatedReadyTime: { type: Date, required: true },
    actualStartTime: { type: Date },
    actualReadyTime: { type: Date },
    completedAt: { type: Date },
    cancelledAt: { type: Date },
    cancellationReason: { type: String },
    qrCodeToken: { type: String, required: true, unique: true, index: true },
    qrUsed: { type: Boolean, default: false },
    pickupVerifiedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    pickupVerifiedAt: { type: Date },
    idempotencyKey: { type: String },
    inventoryReserved: { type: Boolean, default: false },
    inventoryConsumed: { type: Boolean, default: false },
    inventoryReleased: { type: Boolean, default: false },
    statusHistory: { type: [OrderStatusHistorySchema], default: [] },
  },
  { timestamps: true }
);

OrderSchema.index({ 'customer.userId': 1, createdAt: -1 });
OrderSchema.index({ status: 1, kitchenPriorityScore: -1 });
OrderSchema.index(
  { 'customer.userId': 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } }
);

export const Order = mongoose.model<IOrder>('Order', OrderSchema);
