import mongoose, { Schema, Document } from 'mongoose';

export type InventoryMovementType =
  | 'RESTOCK'
  | 'RESERVE'
  | 'CONSUME'
  | 'RELEASE'
  | 'WASTE'
  | 'ADJUSTMENT';

export interface IInventoryMovement extends Document {
  ingredientId: mongoose.Types.ObjectId;
  ingredientName: string;
  type: InventoryMovementType;
  qtyDelta: number;
  previousAvailableQty: number;
  newAvailableQty: number;
  unit: string;
  orderId?: mongoose.Types.ObjectId;
  orderNumber?: string;
  actorId?: mongoose.Types.ObjectId;
  reason?: string;
  createdAt: Date;
}

const InventoryMovementSchema = new Schema<IInventoryMovement>(
  {
    ingredientId: { type: Schema.Types.ObjectId, ref: 'Inventory', required: true, index: true },
    ingredientName: { type: String, required: true },
    type: {
      type: String,
      enum: ['RESTOCK', 'RESERVE', 'CONSUME', 'RELEASE', 'WASTE', 'ADJUSTMENT'],
      required: true,
      index: true,
    },
    qtyDelta: { type: Number, required: true },
    previousAvailableQty: { type: Number, required: true },
    newAvailableQty: { type: Number, required: true },
    unit: { type: String, required: true },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', index: true },
    orderNumber: { type: String },
    actorId: { type: Schema.Types.ObjectId, ref: 'User' },
    reason: { type: String },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

InventoryMovementSchema.index({ createdAt: -1 });

export const InventoryMovement = mongoose.model<IInventoryMovement>(
  'InventoryMovement',
  InventoryMovementSchema
);
