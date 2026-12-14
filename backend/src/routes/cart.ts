import { Router } from 'express';
import { z } from 'zod';
import { CartModel } from '../models/Cart';
import { ProductModel, toClientProduct } from '../models/Product';
import { objectId, parse } from '../middleware/validate';
import { currentUser, requireAuth } from '../middleware/auth';
import { shippingFor } from '../services/orders';
import { HttpError } from '../utils/HttpError';

export const cartRouter = Router();
cartRouter.use(requireAuth);

const MAX_QTY = 10;

/** The cart as the website shows it: live prices and stock, with problems flagged per line. */
export async function cartView(userId: string) {
  const cart = await CartModel.findOne({ user: userId }).lean();
  const ids = cart?.items.map((i) => i.product) ?? [];
  const products = await ProductModel.find({ _id: { $in: ids } }).lean();
  const byId = new Map(products.map((p) => [String(p._id), p]));

  const items = (cart?.items ?? []).flatMap((i) => {
    const p = byId.get(String(i.product));
    if (!p) return [];
    const problem = !p.isActive ? 'unavailable' : p.stock === 0 ? 'out_of_stock' : p.stock < i.quantity ? 'low_stock' : null;
    return [{ product: toClientProduct(p), quantity: i.quantity, lineTotal: p.price * i.quantity, problem }];
  });
  const subtotal = items.reduce((s, i) => s + i.lineTotal, 0);
  const shippingFee = shippingFor(subtotal);
  return { items, subtotal, shippingFee, total: subtotal + shippingFee, canCheckout: items.length > 0 && items.every((i) => !i.problem) };
}

async function assertBuyable(productId: string, quantity: number) {
  const p = await ProductModel.findOne({ _id: productId, isActive: true }, { stock: 1, name: 1 });
  if (!p) throw new HttpError(404, 'Product not found');
  if (p.stock < quantity) throw new HttpError(409, p.stock === 0 ? `"${p.name}" is out of stock` : `Only ${p.stock} left of "${p.name}"`);
}

cartRouter.get('/', async (req, res) => {
  res.json(await cartView(currentUser(req).id));
});

/** Set the quantity of one product (0 removes it). */
cartRouter.put('/items/:productId', async (req, res) => {
  const productId = parse(objectId, req.params.productId);
  const { quantity } = parse(z.object({ quantity: z.number().int().min(0).max(MAX_QTY) }), req.body);
  const userId = currentUser(req).id;
  if (quantity === 0) {
    await CartModel.updateOne({ user: userId }, { $pull: { items: { product: productId } } });
  } else {
    await assertBuyable(productId, quantity);
    // Update the line if it exists, otherwise add it (two atomic steps, no read-modify-write race).
    const updated = await CartModel.updateOne({ user: userId, 'items.product': productId }, { $set: { 'items.$.quantity': quantity } });
    if (updated.matchedCount === 0) {
      await CartModel.updateOne({ user: userId }, { $push: { items: { product: productId, quantity } } }, { upsert: true });
    }
  }
  res.json(await cartView(userId));
});

/** After logging in, the website sends the cart the visitor built as a guest. Quantities are added, capped by stock. */
cartRouter.post('/merge', async (req, res) => {
  const { items } = parse(z.object({ items: z.array(z.object({ productId: objectId, quantity: z.number().int().min(1).max(MAX_QTY) })).max(50) }), req.body);
  const userId = currentUser(req).id;
  const cart = (await CartModel.findOne({ user: userId })) ?? new CartModel({ user: userId, items: [] });
  const products = await ProductModel.find({ _id: { $in: items.map((i) => i.productId) }, isActive: true }, { stock: 1 }).lean();
  const stockOf = new Map(products.map((p) => [String(p._id), p.stock]));

  for (const guest of items) {
    const stock = stockOf.get(guest.productId);
    if (!stock) continue; // gone or sold out: skip it
    const line = cart.items.find((i) => String(i.product) === guest.productId);
    const wanted = Math.min((line?.quantity ?? 0) + guest.quantity, MAX_QTY, stock);
    if (line) line.quantity = wanted;
    else cart.items.push({ product: guest.productId, quantity: wanted });
  }
  await cart.save();
  res.json(await cartView(userId));
});

cartRouter.delete('/', async (req, res) => {
  await CartModel.updateOne({ user: currentUser(req).id }, { $set: { items: [] } });
  res.status(204).end();
});
