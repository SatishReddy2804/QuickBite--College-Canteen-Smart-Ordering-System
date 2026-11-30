import mongoose, { Schema, Document } from 'mongoose';

export interface IUser extends Document {
  name: string;
  email: string;
  passwordHash: string;
  role: 'CUSTOMER' | 'OWNER';
  studentId?: string;
  department?: string;
  phone?: string;
  dietaryPreferences: string[];
  favoriteCategories: mongoose.Types.ObjectId[];
  favoriteMenuItems: mongoose.Types.ObjectId[];
  accountStatus: 'ACTIVE' | 'SUSPENDED';
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['CUSTOMER', 'OWNER'], default: 'CUSTOMER', index: true },
    studentId: { type: String, trim: true },
    department: { type: String, trim: true },
    phone: { type: String, trim: true },
    dietaryPreferences: [{ type: String, default: [] }],
    favoriteCategories: [{ type: Schema.Types.ObjectId, ref: 'Category', default: [] }],
    favoriteMenuItems: [{ type: Schema.Types.ObjectId, ref: 'MenuItem', default: [] }],
    accountStatus: { type: String, enum: ['ACTIVE', 'SUSPENDED'], default: 'ACTIVE' },
    lastLoginAt: { type: Date },
  },
  { timestamps: true }
);

export const User = mongoose.model<IUser>('User', UserSchema);
