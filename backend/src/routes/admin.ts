import { Router } from 'express';
import { z } from 'zod';
import { ORDER_STATUSES, OrderModel, toClientOrder } from '../models/Order';
import { ProductModel, toClientProduct } from '../models/Product';
import { UserModel } from '../models/User';
import { objectId, parse } from '../middleware/validate';
import { requireAdmin } from '../middleware/auth';
import { changeStatus } from '../services/orders';
import { HttpError } from '../utils/HttpError';
import { listProducts } from './products';

export const adminRouter = Router();
adminRouter.use(requireAdmin);

const PAID = ['paid', 'shipped', 'delivered'];
const TZ = 'Asia/Kolkata'; // group sales by Indian calendar days, not UTC

/** Dashboard numbers, all computed inside MongoDB with aggregation pipelines. */
adminRouter.get('/stats', async (req, res) => {
  const { days } = parse(z.object({ days: z.coerce.number().int().min(7).max(90).default(30) }), req.query);
  const since = new Date(Date.now() - days * 86_400_000);

  const [totals, byDay, byStatus, topProducts, lowStock, customers] = await Promise.all([
    OrderModel.aggregate([
      { $match: { status: { $in: PAID }, createdAt: { $gte: since } } },
      { $group: { _id: null, revenue: { $sum: '$total' }, orders: { $sum: 1 }, avgOrder: { $avg: '$total' } } },
    ]),
    OrderModel.aggregate([
      { $match: { status: { $in: PAID }, createdAt: { $gte: since } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: TZ } }, revenue: { $sum: '$total' }, orders: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
    OrderModel.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    OrderModel.aggregate([
      { $match: { status: { $in: PAID }, createdAt: { $gte: since } } },
      { $unwind: '$items' },
      { $group: { _id: '$items.product', name: { $first: '$items.name' }, units: { $sum: '$items.quantity' }, revenue: { $sum: { $multiply: ['$items.price', '$items.quantity'] } } } },
      { $sort: { revenue: -1 } },
      { $limit: 5 },
    ]),
    ProductModel.find({ isActive: true, stock: { $lte: 5 } }, { name: 1, stock: 1, slug: 1 }).sort({ stock: 1 }).limit(8).lean(),
    UserModel.countDocuments({ role: 'customer' }),
  ]);

  // Fill in days with no sales so the chart has no gaps.
  const map = new Map(byDay.map((d) => [d._id as string, d]));
  const series = [];
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
  for (let i = days - 1; i >= 0; i--) {
    const day = fmt.format(new Date(Date.now() - i * 86_400_000));
    series.push({ date: day, revenue: map.get(day)?.revenue ?? 0, orders: map.get(day)?.orders ?? 0 });
  }

  res.json({
    days,
    revenue: totals[0]?.revenue ?? 0,
    orders: totals[0]?.orders ?? 0,
    avgOrderValue: Math.round(totals[0]?.avgOrder ?? 0),
    customers,
    byDay: series,
    byStatus: Object.fromEntries(ORDER_STATUSES.map((s) => [s, byStatus.find((b) => b._id === s)?.count ?? 0])),
    topProducts: topProducts.map((p) => ({ productId: String(p._id), name: p.name, units: p.units, revenue: p.revenue })),
    lowStock: lowStock.map((p) => ({ id: String(p._id), name: p.name, slug: p.slug, stock: p.stock })),
  });
});

adminRouter.get('/products', async (req, res) => {
  res.json(await listProducts(req.query, true));
});

/** One product by id, including hidden ones (for the edit form). */
adminRouter.get('/products/:id', async (req, res) => {
  const product = await ProductModel.findById(parse(objectId, req.params.id)).lean();
  if (!product) throw new HttpError(404, 'Product not found');
  res.json({ product: toClientProduct(product) });
});

adminRouter.get('/orders', async (req, res) => {
  const query = parse(
    z.object({ status: z.enum(ORDER_STATUSES).optional(), page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(50).default(20) }),
    req.query,
  );
  const filter = query.status ? { status: query.status } : {};
  const [orders, total] = await Promise.all([
    OrderModel.find(filter).sort({ createdAt: -1, _id: 1 }).skip((query.page - 1) * query.limit).limit(query.limit).populate<{ user: { name: string; email: string } }>('user', 'name email').lean(),
    OrderModel.countDocuments(filter),
  ]);
  res.json({
    items: orders.map((o) => ({ ...toClientOrder(o), customer: o.user ? { name: o.user.name, email: o.user.email } : null })),
    total,
    page: query.page,
    pages: Math.max(1, Math.ceil(total / query.limit)),
  });
});

adminRouter.patch('/orders/:id', async (req, res) => {
  const id = parse(objectId, req.params.id);
  const { status } = parse(z.object({ status: z.enum(ORDER_STATUSES) }), req.body);
  const order = await changeStatus(id, status);
  res.json({ order: toClientOrder(order.toObject()) });
});
