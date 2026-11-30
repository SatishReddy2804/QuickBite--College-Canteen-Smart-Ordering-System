import mongoose, { Schema, Document } from 'mongoose';

export interface IWebhookEvent extends Document {
  eventId: string;
  eventType: string;
  gateway: 'RAZORPAY';
  gatewayOrderId?: string;
  gatewayPaymentId?: string;
  processedAt: Date;
}

const WebhookEventSchema = new Schema<IWebhookEvent>(
  {
    eventId: { type: String, required: true, unique: true, index: true },
    eventType: { type: String, required: true },
    gateway: { type: String, enum: ['RAZORPAY'], default: 'RAZORPAY' },
    gatewayOrderId: { type: String },
    gatewayPaymentId: { type: String },
    processedAt: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

export const WebhookEvent = mongoose.model<IWebhookEvent>('WebhookEvent', WebhookEventSchema);
