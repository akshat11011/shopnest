import { Router } from 'express';
import { z } from 'zod';
import { OrderModel, toClientOrder } from '../models/Order';
import { objectId, parse } from '../middleware/validate';
import { currentUser, requireAuth } from '../middleware/auth';
import { cancelOrder, markPaid, placeOrder } from '../services/orders';
import { mockProvider, payments, type CheckoutSession } from '../services/payments';
import { HttpError } from '../utils/HttpError';

export const ordersRouter = Router();
ordersRouter.use(requireAuth);

const addressSchema = z.object({
  fullName: z.string().trim().min(2).max(80),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/, 'must be a 10-digit Indian mobile number'),
  line1: z.string().trim().min(3).max(120),
  line2: z.string().trim().max(120).optional(),
  city: z.string().trim().min(2).max(60),
  state: z.string().trim().min(2).max(60),
  pincode: z.string().trim().regex(/^[1-9]\d{5}$/, 'must be a 6-digit pincode'),
});

/** My order, or 404 (also for someone else's order: don't reveal that it exists). */
async function myOrder(orderId: string, userId: string) {
  const order = await OrderModel.findOne({ _id: parse(objectId, orderId), user: userId });
  if (!order) throw new HttpError(404, 'Order not found');
  return order;
}

/** Create (or reuse) the payment-provider order for one of our orders. */
async function checkoutFor(order: InstanceType<typeof OrderModel>): Promise<CheckoutSession> {
  const provider = payments();
  if (order.payment?.providerOrderId && order.payment.provider === provider.name) {
    return { provider: provider.name, providerOrderId: order.payment.providerOrderId, amount: order.total, currency: 'INR', keyId: provider.publicKey };
  }
  const session = await provider.createOrder(order.total, String(order._id));
  order.set('payment', { provider: session.provider, providerOrderId: session.providerOrderId });
  await order.save();
  return session;
}

/** Checkout: turns the cart into an order (stock reserved) and starts a payment for its total. */
ordersRouter.post('/', async (req, res) => {
  const { address } = parse(z.object({ address: addressSchema }), req.body);
  const order = await placeOrder(currentUser(req).id, address);
  let checkout: CheckoutSession;
  try {
    checkout = await checkoutFor(order);
  } catch (err) {
    await cancelOrder(String(order._id)); // payment provider down: give the stock back
    console.error('[payments] could not create payment order', err);
    throw new HttpError(502, 'Payment service is unavailable, please try again');
  }
  res.status(201).json({ order: toClientOrder(order.toObject()), checkout });
});

/** Pay again for a pending order (e.g. the payment window was closed). */
ordersRouter.post('/:id/checkout', async (req, res) => {
  const order = await myOrder(req.params.id, currentUser(req).id);
  if (order.status !== 'pending') throw new HttpError(409, 'This order is not awaiting payment');
  res.json({ checkout: await checkoutFor(order) });
});

/**
 * The browser sends what the payment window returned. We only trust it after checking the
 * signature against the provider order id WE stored, so a payment for a different (cheaper)
 * order can't be replayed here.
 */
ordersRouter.post('/:id/verify', async (req, res) => {
  const body = parse(z.object({ paymentId: z.string().min(1).max(100), signature: z.string().min(1).max(200) }), req.body);
  const order = await myOrder(req.params.id, currentUser(req).id);
  const providerOrderId = order.payment?.providerOrderId;
  if (!providerOrderId) throw new HttpError(409, 'No payment was started for this order');
  if (order.status === 'paid' && order.payment?.paymentId === body.paymentId) {
    res.json({ order: toClientOrder(order.toObject()) }); // same payment confirmed twice: fine
    return;
  }
  if (!payments().verify({ providerOrderId, paymentId: body.paymentId, signature: body.signature })) {
    throw new HttpError(400, 'Payment could not be verified');
  }
  const paid = await markPaid(String(order._id), body.paymentId);
  res.json({ order: toClientOrder(paid.toObject()) });
});

/**
 * Demo payments, only when no Razorpay keys are configured: stands in for the Razorpay window
 * and returns a signed "payment", which the website then sends to /verify like a real one.
 */
ordersRouter.post('/:id/mock-pay', async (req, res) => {
  if (payments().name !== 'mock') throw new HttpError(404, 'Route not found');
  const order = await myOrder(req.params.id, currentUser(req).id);
  if (order.status !== 'pending' || !order.payment?.providerOrderId) throw new HttpError(409, 'This order is not awaiting payment');
  const proof = mockProvider.pay(order.payment.providerOrderId);
  res.json({ paymentId: proof.paymentId, signature: proof.signature });
});

ordersRouter.get('/', async (req, res) => {
  const orders = await OrderModel.find({ user: currentUser(req).id }).sort({ createdAt: -1 }).limit(100).lean();
  res.json({ items: orders.map(toClientOrder) });
});

ordersRouter.get('/:id', async (req, res) => {
  const order = await myOrder(req.params.id, currentUser(req).id);
  res.json({ order: toClientOrder(order.toObject()) });
});

ordersRouter.post('/:id/cancel', async (req, res) => {
  const me = currentUser(req).id;
  await myOrder(req.params.id, me);
  const order = await cancelOrder(req.params.id, { user: me });
  res.json({ order: toClientOrder(order.toObject()) });
});
