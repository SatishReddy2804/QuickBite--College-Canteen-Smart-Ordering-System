import mongoose, { Schema, Document } from 'mongoose';

export interface IMenuItem extends Document {
  name: string;
  description: string;
  category: mongoose.Types.ObjectId;
  price: number;
  variableCost: number;
  image: string;
  isAvailable: boolean;
  isSoldOut: boolean;
  prepTimeMinutes: number;
  dietary: 'VEG' | 'NON_VEG' | 'VEGAN';
  allergens: string[];
  isSpecialToday: boolean;
  discountPercent: number;
  inventoryTrackingMode: 'RECIPE_BASED' | 'DIRECT_STOCK';
  directStockQuantity?: number;
  directReservedQuantity: number;
  version: number;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const MenuItemSchema = new Schema<IMenuItem>(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    category: { type: Schema.Types.ObjectId, ref: 'Category', required: true, index: true },
    price: { type: Number, required: true, min: 0 },
    variableCost: { type: Number, required: true, default: 0, min: 0 },
    image: { type: String, default: '' },
    isAvailable: { type: Boolean, default: true, index: true },
    isSoldOut: { type: Boolean, default: false, index: true },
    prepTimeMinutes: { type: Number, default: 10, min: 1 },
    dietary: { type: String, enum: ['VEG', 'NON_VEG', 'VEGAN'], default: 'VEG' },
    allergens: [{ type: String, default: [] }],
    isSpecialToday: { type: Boolean, default: false },
    discountPercent: { type: Number, default: 0, min: 0, max: 100 },
    inventoryTrackingMode: {
      type: String,
      enum: ['RECIPE_BASED', 'DIRECT_STOCK'],
      default: 'RECIPE_BASED',
    },
    directStockQuantity: { type: Number, min: 0 },
    directReservedQuantity: { type: Number, default: 0, min: 0 },
    version: { type: Number, default: 1 },
    isArchived: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

MenuItemSchema.index({ category: 1, isAvailable: 1, isSoldOut: 1, isArchived: 1 });

export const MenuItem = mongoose.model<IMenuItem>('MenuItem', MenuItemSchema);
