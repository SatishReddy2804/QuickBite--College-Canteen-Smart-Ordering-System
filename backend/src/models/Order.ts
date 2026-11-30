import mongoose, { Schema, Document } from 'mongoose';

export interface IOrderItem {
  menuItemId: mongoose.Types.ObjectId;
  name: string;
  unitPrice: number;
  quantity: number;
  itemSubtotal: number;
  customization?: string;
}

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
  estimatedReadyTime: Date;
  actualStartTime?: Date;
  actualReadyTime?: Date;
  completedAt?: Date;
  cancellationReason?: string;
  qrCodeToken: string;
  createdAt: Date;
  updatedAt: Date;
}

const OrderItemSchema = new Schema<IOrderItem>(
  {
    menuItemId: { type: Schema.Types.ObjectId, ref: 'MenuItem', required: true },
    name: { type: String, required: true },
    unitPrice: { type: Number, required: true },
    quantity: { type: Number, required: true, min: 1 },
    itemSubtotal: { type: Number, required: true },
    customization: { type: String, default: '' },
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
      enum: ['UNPAID', 'PAID', 'PENDING', 'FAILED', 'REFUNDED'],
      default: 'UNPAID',
      index: true,
    },
    pickupPreference: {
      type: String,
      enum: ['ASAP', 'SCHEDULED'],
      default: 'ASAP',
    },
    pickupSlot: {
      startTime: String,
      endTime: String,
      slotWindow: String,
    },
    kitchenPriorityScore: { type: Number, default: 0, index: true },
    queuePosition: { type: Number },
    estimatedReadyTime: { type: Date, required: true },
    actualStartTime: { type: Date },
    actualReadyTime: { type: Date },
    completedAt: { type: Date },
    cancellationReason: { type: String },
    qrCodeToken: { type: String, required: true },
  },
  { timestamps: true }
);

OrderSchema.index({ 'customer.userId': 1, createdAt: -1 });
OrderSchema.index({ status: 1, kitchenPriorityScore: -1 });

export const Order = mongoose.model<IOrder>('Order', OrderSchema);
