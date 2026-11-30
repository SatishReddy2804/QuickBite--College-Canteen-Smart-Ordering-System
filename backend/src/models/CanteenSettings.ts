import mongoose, { Schema, Document } from 'mongoose';

export interface ICanteenSettings extends Document {
  key: string;
  canteenName: string;
  isOpen: boolean;
  closureMessage: string;
  scheduleEnabled: boolean;
  openTime: string; // HH:MM in campus timezone
  closeTime: string; // HH:MM in campus timezone
  allowScheduledWhenClosed: boolean;
  kitchenCapacity: number;
  updatedBy?: mongoose.Types.ObjectId;
  updatedAt: Date;
}

const CanteenSettingsSchema = new Schema<ICanteenSettings>(
  {
    key: { type: String, required: true, unique: true, default: 'DEFAULT' },
    canteenName: { type: String, default: 'QuickBite Campus Canteen' },
    isOpen: { type: Boolean, default: true },
    closureMessage: {
      type: String,
      default: 'The canteen kitchen is temporarily closed. Please check back soon.',
    },
    scheduleEnabled: { type: Boolean, default: false },
    openTime: { type: String, default: '08:00' },
    closeTime: { type: String, default: '20:30' },
    allowScheduledWhenClosed: { type: Boolean, default: true },
    kitchenCapacity: { type: Number, default: 4, min: 1, max: 20 },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export const CanteenSettings = mongoose.model<ICanteenSettings>(
  'CanteenSettings',
  CanteenSettingsSchema
);
