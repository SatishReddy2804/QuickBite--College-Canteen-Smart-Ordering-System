import mongoose, { Schema, Document } from 'mongoose';

export interface ICategory extends Document {
  name: string;
  slug: string;
  icon: string;
  sortOrder: number;
  mealPeriod: 'BREAKFAST' | 'LUNCH' | 'SNACKS' | 'EVENING' | 'ALL_DAY';
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const CategorySchema = new Schema<ICategory>(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    icon: { type: String, default: 'Utensils' },
    sortOrder: { type: Number, default: 0 },
    mealPeriod: {
      type: String,
      enum: ['BREAKFAST', 'LUNCH', 'SNACKS', 'EVENING', 'ALL_DAY'],
      default: 'ALL_DAY',
    },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const Category = mongoose.model<ICategory>('Category', CategorySchema);
