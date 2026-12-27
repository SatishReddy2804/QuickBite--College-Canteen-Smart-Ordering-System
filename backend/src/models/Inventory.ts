import mongoose, { Schema, Document } from 'mongoose';

export interface IInventory extends Document {
  name: string;
  category: string;
  availableQty: number;
  reservedQty: number;
  unit: 'KG' | 'GRAMS' | 'LITERS' | 'ML' | 'PIECES' | 'PACKS';
  costPerUnit: number;
  reorderThreshold: number;
  targetStockLevel?: number;
  supplierInfo?: string;
  expiryDate?: Date;
  lastRestockedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const InventorySchema = new Schema<IInventory>(
  {
    name: { type: String, required: true, trim: true, unique: true },
    category: { type: String, default: 'GENERAL' },
    availableQty: { type: Number, required: true, default: 0, min: 0 },
    reservedQty: { type: Number, default: 0, min: 0 },
    unit: {
      type: String,
      enum: ['KG', 'GRAMS', 'LITERS', 'ML', 'PIECES', 'PACKS'],
      default: 'PIECES',
    },
    costPerUnit: { type: Number, required: true, default: 0 },
    reorderThreshold: { type: Number, default: 10 },
    targetStockLevel: { type: Number, min: 0 },
    supplierInfo: { type: String },
    expiryDate: { type: Date },
    lastRestockedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export const Inventory = mongoose.model<IInventory>('Inventory', InventorySchema);
