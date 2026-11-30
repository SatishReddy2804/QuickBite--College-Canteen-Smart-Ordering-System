import mongoose, { Schema, Document } from 'mongoose';

export interface IPreparationSuggestion extends Document {
  date: string;
  mealPeriod: 'BREAKFAST' | 'LUNCH' | 'SNACKS' | 'EVENING';
  menuItemId: mongoose.Types.ObjectId;
  name: string;
  historicalAvgSold: number;
  forecastedDemand: number;
  confirmedOrders: number;
  currentStock: number;
  recommendedPrepQty: number;
  actualPreparedQty?: number;
  sellingPrice: number;
  variableCost: number;
  grossContribution: number;
  confidenceLabel: 'INSUFFICIENT_DATA' | 'BASELINE_HEURISTIC' | 'TRAINED_MODEL';
  shortageRisk: 'LOW' | 'MEDIUM' | 'HIGH';
  wasteRisk: 'LOW' | 'MEDIUM' | 'HIGH';
  explanation: string;
  limitingIngredient?: string;
  status: 'PENDING' | 'APPROVED' | 'MODIFIED' | 'REJECTED' | 'PREPARED';
  ownerNotes?: string;
  createdAt: Date;
  updatedAt: Date;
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
    historicalAvgSold: { type: Number, default: 0 },
    forecastedDemand: { type: Number, required: true, default: 0 },
    confirmedOrders: { type: Number, required: true, default: 0 },
    currentStock: { type: Number, required: true, default: 0 },
    recommendedPrepQty: { type: Number, required: true, default: 0 },
    actualPreparedQty: { type: Number },
    sellingPrice: { type: Number, required: true, default: 0 },
    variableCost: { type: Number, required: true, default: 0 },
    grossContribution: { type: Number, required: true, default: 0 },
    confidenceLabel: {
      type: String,
      enum: ['INSUFFICIENT_DATA', 'BASELINE_HEURISTIC', 'TRAINED_MODEL'],
      default: 'INSUFFICIENT_DATA',
    },
    shortageRisk: {
      type: String,
      enum: ['LOW', 'MEDIUM', 'HIGH'],
      default: 'LOW',
    },
    wasteRisk: {
      type: String,
      enum: ['LOW', 'MEDIUM', 'HIGH'],
      default: 'LOW',
    },
    explanation: { type: String, default: '' },
    limitingIngredient: { type: String },
    status: {
      type: String,
      enum: ['PENDING', 'APPROVED', 'MODIFIED', 'REJECTED', 'PREPARED'],
      default: 'PENDING',
    },
    ownerNotes: { type: String },
  },
  { timestamps: true }
);

PreparationSuggestionSchema.index({ date: 1, mealPeriod: 1, menuItemId: 1 }, { unique: true });

export const PreparationSuggestion = mongoose.model<IPreparationSuggestion>(
  'PreparationSuggestion',
  PreparationSuggestionSchema
);
