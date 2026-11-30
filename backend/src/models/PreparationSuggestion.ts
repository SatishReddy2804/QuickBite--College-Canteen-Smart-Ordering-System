import mongoose, { Schema, Document } from 'mongoose';

export interface IPreparationSuggestion extends Document {
  date: string;
  mealPeriod: 'BREAKFAST' | 'LUNCH' | 'SNACKS' | 'EVENING';
  menuItemId: mongoose.Types.ObjectId;
  name: string;
  forecastedDemand: number;
  confirmedOrders: number;
  currentStock: number;
  recommendedPrepQty: number;
  sellingPrice: number;
  variableCost: number;
  grossContribution: number;
  confidenceLabel: 'HIGH' | 'MEDIUM' | 'BASELINE';
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'PREPARED';
  createdAt: Date;
}

const PreparationSuggestionSchema = new Schema<IPreparationSuggestion>(
  {
    date: { type: String, required: true, index: true },
    mealPeriod: {
      type: String,
      enum: ['BREAKFAST', 'LUNCH', 'SNACKS', 'EVENING'],
      required: true,
      index: true,
    },
    menuItemId: { type: Schema.Types.ObjectId, ref: 'MenuItem', required: true },
    name: { type: String, required: true },
    forecastedDemand: { type: Number, required: true, default: 0 },
    confirmedOrders: { type: Number, required: true, default: 0 },
    currentStock: { type: Number, required: true, default: 0 },
    recommendedPrepQty: { type: Number, required: true, default: 0 },
    sellingPrice: { type: Number, required: true, default: 0 },
    variableCost: { type: Number, required: true, default: 0 },
    grossContribution: { type: Number, required: true, default: 0 },
    confidenceLabel: {
      type: String,
      enum: ['HIGH', 'MEDIUM', 'BASELINE'],
      default: 'BASELINE',
    },
    status: {
      type: String,
      enum: ['PENDING', 'APPROVED', 'REJECTED', 'PREPARED'],
      default: 'PENDING',
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const PreparationSuggestion = mongoose.model<IPreparationSuggestion>(
  'PreparationSuggestion',
  PreparationSuggestionSchema
);
