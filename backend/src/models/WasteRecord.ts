import mongoose, { Schema, Document } from 'mongoose';

export interface IWasteRecord extends Document {
  date: string;
  mealPeriod: string;
  menuItemId?: mongoose.Types.ObjectId;
  itemName: string;
  preparedQty: number;
  soldQty: number;
  wastedQty: number;
  reason: 'EXPIRED' | 'OVERCOOKED' | 'DROPPED' | 'UNSOLD_END_OF_DAY';
  estimatedCost: number;
  createdAt: Date;
}

const WasteRecordSchema = new Schema<IWasteRecord>(
  {
    date: { type: String, required: true, index: true },
    mealPeriod: { type: String, required: true },
    menuItemId: { type: Schema.Types.ObjectId, ref: 'MenuItem' },
    itemName: { type: String, required: true },
    preparedQty: { type: Number, required: true, default: 0 },
    soldQty: { type: Number, required: true, default: 0 },
    wastedQty: { type: Number, required: true, default: 0 },
    reason: {
      type: String,
      enum: ['EXPIRED', 'OVERCOOKED', 'DROPPED', 'UNSOLD_END_OF_DAY'],
      default: 'UNSOLD_END_OF_DAY',
    },
    estimatedCost: { type: Number, required: true, default: 0 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const WasteRecord = mongoose.model<IWasteRecord>('WasteRecord', WasteRecordSchema);
