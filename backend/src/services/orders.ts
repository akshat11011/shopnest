import mongoose, { type ClientSession } from 'mongoose';
import { CartModel } from '../models/Cart';
import { OrderModel, NEXT_STATUS, type OrderStatus } from '../models/Order';
import { ProductModel } from '../models/Product';
import { env } from '../config/env';
import { HttpError } from '../utils/HttpError';

export const FREE_SHIPPING_FROM = 99_900; // ₹999, in paise
export const SHIPPING_FEE = 4_900; // ₹49

export const shippingFor = (subtotal: number) => (subtotal === 0 || subtotal >= FREE_SHIPPING_FROM ? 0 : SHIPPING_FEE);

export interface Address {
  fullName: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pincode: string;
}

/**
 * Turn the cart into an order, in ONE transaction:
 *  1. reserve stock with a conditional update ("only if stock >= quantity"), so two buyers
 *     can never both get the last item and stock can never go negative;
 *  2. create the order with a price snapshot taken from the database (never from the browser);
 *  3. empty the cart.
 * If any step fails, MongoDB rolls everything back.
 */
export async function placeOrder(userId: string, address: Address) {
  return mongoose.connection.transaction(async (session) => {
    const cart = await CartModel.findOne({ user: userId }).session(session);
    if (!cart || cart.items.length === 0) throw new HttpError(400, 'Your cart is empty');

    const products = await ProductModel.find({ _id: { $in: cart.items.map((i) => i.product) }, isActive: true }).session(session);
    const byId = new Map(products.map((p) => [String(p._id), p]));

    const items = [];
    for (const item of cart.items) {
      const product = byId.get(String(item.product));
      if (!product) throw new HttpError(409, 'An item in your cart is no longer available');
      const reserved = await ProductModel.updateOne(
        { _id: product._id, isActive: true, stock: { $gte: item.quantity } },
        { $inc: { stock: -item.quantity } },
        { session },
      );
      if (reserved.modifiedCount === 0) {
        throw new HttpError(409, product.stock > 0 ? `Only ${product.stock} left of "${product.name}"` : `"${product.name}" is out of stock`);
      }
      items.push({ product: product._id, name: product.name, image: product.images[0]?.url ?? '', price: product.price, quantity: item.quantity });
    }

    const subtotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
    const shippingFee = shippingFor(subtotal);
    const [order] = await OrderModel.create(
      [{ user: userId, items, shippingAddress: address, subtotal, shippingFee, total: subtotal + shippingFee, status: 'pending', statusHistory: [{ status: 'pending', at: new Date() }] }],
      { session },
    );
    cart.set("items", []);
    await cart.save({ session });
    return order;
  });
}

/** Put reserved stock back (inside the caller's transaction). */
async function restock(items: { product: unknown; quantity?: number | null }[], session: ClientSession) {
  for (const i of items) await ProductModel.updateOne({ _id: i.product }, { $inc: { stock: i.quantity ?? 0 } }, { session });
}

/**
 * Cancel an order and return its stock. The status check is part of the update itself,
 * so an order can't be cancelled twice (which would restock twice).
 */
export async function cancelOrder(orderId: string, filter: Record<string, unknown> = {}) {
  return mongoose.connection.transaction(async (session) => {
    const order = await OrderModel.findOneAndUpdate(
      { _id: orderId, status: { $in: ['pending', 'paid'] }, ...filter },
      { $set: { status: 'cancelled' }, $push: { statusHistory: { status: 'cancelled', at: new Date() } } },
      { session, returnDocument: 'after' },
    );
    if (!order) throw new HttpError(409, 'This order can no longer be cancelled');
    await restock(order.items, session);
    return order;
  });
}

/** Admin moves an order along: pending → paid → shipped → delivered (or cancelled). */
export async function changeStatus(orderId: string, next: OrderStatus) {
  if (next === 'cancelled') return cancelOrder(orderId);
  const allowedFrom = (Object.keys(NEXT_STATUS) as OrderStatus[]).filter((s) => NEXT_STATUS[s].includes(next));
  const order = await OrderModel.findOneAndUpdate(
    { _id: orderId, status: { $in: allowedFrom } },
    { $set: { status: next }, $push: { statusHistory: { status: next, at: new Date() } } },
    { returnDocument: 'after' },
  );
  if (!order) {
    const exists = await OrderModel.exists({ _id: orderId });
    throw new HttpError(exists ? 409 : 404, exists ? `Can't change this order to "${next}"` : 'Order not found');
  }
  return order;
}

/** Mark paid after the payment signature was verified. Only a pending order can become paid. */
export async function markPaid(orderId: string, paymentId: string) {
  const order = await OrderModel.findOneAndUpdate(
    { _id: orderId, status: 'pending' },
    {
      $set: { status: 'paid', 'payment.paymentId': paymentId, 'payment.paidAt': new Date() },
      $push: { statusHistory: { status: 'paid', at: new Date() } },
    },
    { returnDocument: 'after' },
  );
  if (!order) throw new HttpError(409, 'This order is no longer awaiting payment');
  return order;
}

/** Unpaid orders hold stock; release it after a while so items don't stay locked forever. */
export async function expireStaleOrders(now = new Date()) {
  const cutoff = new Date(now.getTime() - env.pendingOrderTtlMinutes * 60_000);
  const stale = await OrderModel.find({ status: 'pending', createdAt: { $lt: cutoff } }, { _id: 1 });
  let expired = 0;
  for (const o of stale) {
    try {
      await cancelOrder(String(o._id), { status: 'pending' });
      expired++;
    } catch {
      // paid or cancelled in the meantime: fine
    }
  }
  return expired;
}
