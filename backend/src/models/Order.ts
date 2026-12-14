import { Schema, model, Types, type InferSchemaType } from 'mongoose';

export const ORDER_STATUSES = ['pending', 'paid', 'shipped', 'delivered', 'cancelled'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** Allowed status changes. Anything else is rejected. */
export const NEXT_STATUS: Record<OrderStatus, OrderStatus[]> = {
  pending: ['paid', 'cancelled'],
  paid: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
};

const orderSchema = new Schema(
  {
    user: { type: Types.ObjectId, ref: 'User', required: true, index: true },
    // A snapshot: later price or name changes don't rewrite old orders.
    items: [
      {
        _id: false,
        product: { type: Types.ObjectId, ref: 'Product', required: true },
        name: String,
        image: String,
        price: Number, // paise, at the time of ordering
        quantity: Number,
      },
    ],
    shippingAddress: {
      fullName: String,
      phone: String,
      line1: String,
      line2: String,
      city: String,
      state: String,
      pincode: String,
    },
    subtotal: { type: Number, required: true },
    shippingFee: { type: Number, required: true },
    total: { type: Number, required: true },
    status: { type: String, enum: ORDER_STATUSES, default: 'pending', index: true },
    statusHistory: [{ _id: false, status: String, at: Date }],
    payment: {
      provider: { type: String, enum: ['razorpay', 'mock'] },
      providerOrderId: { type: String, index: true },
      paymentId: String,
      paidAt: Date,
    },
  },
  { timestamps: true },
);

orderSchema.index({ status: 1, createdAt: -1 });

export type Order = InferSchemaType<typeof orderSchema>;
export const OrderModel = model('Order', orderSchema);

/** Structural type, so it accepts lean objects and documents alike. */
interface OrderLike {
  _id: unknown;
  items: { product: unknown; name?: string | null; image?: string | null; price?: number | null; quantity?: number | null }[];
  shippingAddress?: unknown;
  subtotal: number;
  shippingFee: number;
  total: number;
  status?: string | null;
  statusHistory?: unknown;
  payment?: { paidAt?: Date | null } | null;
  createdAt?: Date;
}

export function toClientOrder(o: OrderLike) {
  return {
    id: String(o._id),
    items: o.items.map((i) => ({ productId: String(i.product), name: i.name, image: i.image, price: i.price, quantity: i.quantity })),
    shippingAddress: o.shippingAddress,
    subtotal: o.subtotal,
    shippingFee: o.shippingFee,
    total: o.total,
    status: o.status,
    statusHistory: o.statusHistory,
    paidAt: o.payment?.paidAt ?? null,
    createdAt: o.createdAt,
  };
}
