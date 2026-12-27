import mongoose, { Schema, Document } from 'mongoose';

export type PaymentGateway = 'RAZORPAY' | 'DEV_SIMULATOR' | 'PAY_AT_COUNTER';
export type PaymentStatus = 'PENDING' | 'SUCCESS' | 'FAILED' | 'REFUND_PENDING' | 'REFUNDED';

export interface IPayment extends Document {
  orderId: mongoose.Types.ObjectId;
  orderNumber: string;
  customerId: mongoose.Types.ObjectId;
  gateway: PaymentGateway;
  gatewayOrderId?: string;
  gatewayPaymentId?: string;
  signature?: string;
  method?: string;
  amount: number;
  amountPaise: number;
  currency: string;
  status: PaymentStatus;
  reconciliationStatus: 'UNRECONCILED' | 'VERIFIED' | 'SIMULATED' | 'REFUNDED' | 'FAILED';
  verifiedAt?: Date;
  failureReason?: string;
  failureDiagnostics?: {
    code?: string;
    description?: string;
    source?: string;
    step?: string;
    reason?: string;
    paymentId?: string;
    orderId?: string;
    httpStatus?: number;
    recordedAt?: Date;
  };
  settlementStatus: 'NOT_APPLICABLE' | 'PENDING_SETTLEMENT' | 'SETTLED';
  refundId?: string;
  refundAmount?: number;
  refundReason?: string;
  refundedAt?: Date;
  isSimulated: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const PaymentSchema = new Schema<IPayment>(
  {
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, unique: true, index: true },
    orderNumber: { type: String, required: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    gateway: {
      type: String,
      enum: ['RAZORPAY', 'DEV_SIMULATOR', 'PAY_AT_COUNTER'],
      required: true,
    },
    gatewayOrderId: { type: String, index: true },
    gatewayPaymentId: { type: String, index: true },
    signature: { type: String },
    method: { type: String },
    amount: { type: Number, required: true },
    amountPaise: { type: Number, required: true },
    currency: { type: String, default: 'INR' },
    status: {
      type: String,
      enum: ['PENDING', 'SUCCESS', 'FAILED', 'REFUND_PENDING', 'REFUNDED'],
      default: 'PENDING',
      index: true,
    },
    reconciliationStatus: {
      type: String,
      enum: ['UNRECONCILED', 'VERIFIED', 'SIMULATED', 'REFUNDED', 'FAILED'],
      default: 'UNRECONCILED',
    },
    verifiedAt: { type: Date },
    failureReason: { type: String },
    failureDiagnostics: {
      code: String,
      description: String,
      source: String,
      step: String,
      reason: String,
      paymentId: String,
      orderId: String,
      httpStatus: Number,
      recordedAt: Date,
    },
    settlementStatus: {
      type: String,
      enum: ['NOT_APPLICABLE', 'PENDING_SETTLEMENT', 'SETTLED'],
      default: 'NOT_APPLICABLE',
    },
    refundId: { type: String },
    refundAmount: { type: Number },
    refundReason: { type: String },
    refundedAt: { type: Date },
    isSimulated: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const Payment = mongoose.model<IPayment>('Payment', PaymentSchema);
