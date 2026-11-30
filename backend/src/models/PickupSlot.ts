import mongoose, { Schema, Document } from 'mongoose';

export interface IPickupSlot extends Document {
  date: string;
  startTime: string;
  endTime: string;
  windowLabel: string;
  maxCapacity: number;
  reservedCount: number;
  status: 'AVAILABLE' | 'LIMITED' | 'FULL';
  createdAt: Date;
}

const PickupSlotSchema = new Schema<IPickupSlot>(
  {
    date: { type: String, required: true, index: true },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
    windowLabel: { type: String, required: true },
    maxCapacity: { type: Number, required: true, default: 20 },
    reservedCount: { type: Number, default: 0, min: 0 },
    status: {
      type: String,
      enum: ['AVAILABLE', 'LIMITED', 'FULL'],
      default: 'AVAILABLE',
      index: true,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

PickupSlotSchema.index({ date: 1, startTime: 1 }, { unique: true });

export const PickupSlot = mongoose.model<IPickupSlot>('PickupSlot', PickupSlotSchema);
