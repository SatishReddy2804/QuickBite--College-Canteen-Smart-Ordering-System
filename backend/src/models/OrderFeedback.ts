import mongoose, { Schema, Document } from 'mongoose';

export interface IOrderFeedback extends Document {
  orderId: mongoose.Types.ObjectId;
  orderNumber: string;
  customerId: mongoose.Types.ObjectId;
  menuItemIds: mongoose.Types.ObjectId[];
  overallRating: number;
  foodQualityRating: number;
  tasteRating: number;
  packagingRating: number;
  pickupExperienceRating: number;
  comment?: string;
  suggestions?: string;
  moderationStatus: 'PUBLISHED' | 'FLAGGED' | 'HIDDEN';
  createdAt: Date;
  updatedAt: Date;
}

const OrderFeedbackSchema = new Schema<IOrderFeedback>(
  {
    orderId: {
      type: Schema.Types.ObjectId,
      ref: 'Order',
      required: true,
      unique: true,
      index: true,
    },
    orderNumber: { type: String, required: true, index: true },
    customerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    menuItemIds: [{ type: Schema.Types.ObjectId, ref: 'MenuItem' }],
    overallRating: { type: Number, required: true, min: 1, max: 5 },
    foodQualityRating: { type: Number, required: true, min: 1, max: 5 },
    tasteRating: { type: Number, required: true, min: 1, max: 5 },
    packagingRating: { type: Number, required: true, min: 1, max: 5 },
    pickupExperienceRating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, trim: true, maxlength: 500, default: '' },
    suggestions: { type: String, trim: true, maxlength: 500, default: '' },
    moderationStatus: {
      type: String,
      enum: ['PUBLISHED', 'FLAGGED', 'HIDDEN'],
      default: 'PUBLISHED',
    },
  },
  { timestamps: true }
);

OrderFeedbackSchema.index({ customerId: 1, createdAt: -1 });
OrderFeedbackSchema.index({ overallRating: 1, createdAt: -1 });

export const OrderFeedback = mongoose.model<IOrderFeedback>('OrderFeedback', OrderFeedbackSchema);
