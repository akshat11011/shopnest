import { Schema, model, Types } from 'mongoose';

/** One cart per user, kept on the server so it follows you across devices. */
const cartSchema = new Schema(
  {
    user: { type: Types.ObjectId, ref: 'User', required: true, unique: true },
    items: {
      type: [
        {
          _id: false,
          product: { type: Types.ObjectId, ref: 'Product', required: true },
          quantity: { type: Number, required: true, min: 1, max: 10 },
        },
      ],
      default: [],
    },
  },
  { timestamps: true },
);

export const CartModel = model('Cart', cartSchema);
