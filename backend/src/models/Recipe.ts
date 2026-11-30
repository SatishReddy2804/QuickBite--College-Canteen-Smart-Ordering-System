import mongoose, { Schema, Document } from 'mongoose';

export interface IRecipeIngredient {
  ingredientId: mongoose.Types.ObjectId;
  name: string;
  requiredQty: number;
  unit: string;
}

export interface IRecipe extends Document {
  menuItemId: mongoose.Types.ObjectId;
  ingredients: IRecipeIngredient[];
  updatedAt: Date;
}

const RecipeIngredientSchema = new Schema<IRecipeIngredient>(
  {
    ingredientId: { type: Schema.Types.ObjectId, ref: 'Inventory', required: true },
    name: { type: String, required: true },
    requiredQty: { type: Number, required: true, min: 0 },
    unit: { type: String, required: true },
  },
  { _id: false }
);

const RecipeSchema = new Schema<IRecipe>(
  {
    menuItemId: { type: Schema.Types.ObjectId, ref: 'MenuItem', required: true, unique: true, index: true },
    ingredients: [RecipeIngredientSchema],
  },
  { timestamps: { createdAt: false, updatedAt: true } }
);

export const Recipe = mongoose.model<IRecipe>('Recipe', RecipeSchema);
