import { Router } from 'express';
import { z } from 'zod';
import { Types, type QueryFilter, type SortOrder } from 'mongoose';
import { CATEGORIES, ProductModel, slugify, toClientProduct, type Product } from '../models/Product';
import { ReviewModel } from '../models/Review';
import { OrderModel } from '../models/Order';
import { UserModel } from '../models/User';
import { objectId, parse } from '../middleware/validate';
import { currentUser, requireAdmin, requireAuth } from '../middleware/auth';
import { deleteImage } from '../services/storage';
import { HttpError } from '../utils/HttpError';

export const productsRouter = Router();

const SORTS = {
  newest: { createdAt: -1 },
  price_asc: { price: 1 },
  price_desc: { price: -1 },
  rating: { ratingAvg: -1, ratingCount: -1 },
} satisfies Record<string, Record<string, SortOrder>>;

const listSchema = z.object({
  q: z.string().trim().max(80).optional(),
  category: z.enum(CATEGORIES).optional(),
  brand: z.string().trim().max(40).optional(), // comma-separated
  minPrice: z.coerce.number().int().min(0).optional(), // paise
  maxPrice: z.coerce.number().int().min(0).optional(),
  inStock: z.enum(['true', 'false']).optional(),
  sort: z.enum(['relevance', 'newest', 'price_asc', 'price_desc', 'rating']).optional(),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  limit: z.coerce.number().int().min(1).max(48).default(12),
});

/** Builds the MongoDB filter from the catalog's query string (also used by the admin list). */
export function catalogFilter(query: z.infer<typeof listSchema>, includeInactive = false) {
  const filter: QueryFilter<Product> = includeInactive ? {} : { isActive: true };
  if (query.q) filter.$text = { $search: query.q };
  if (query.category) filter.category = query.category;
  if (query.brand) filter.brand = { $in: query.brand.split(',').map((b) => b.trim()).filter(Boolean) };
  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    filter.price = { ...(query.minPrice !== undefined && { $gte: query.minPrice }), ...(query.maxPrice !== undefined && { $lte: query.maxPrice }) };
  }
  if (query.inStock === 'true') filter.stock = { $gt: 0 };
  return filter;
}

export async function listProducts(rawQuery: unknown, includeInactive = false) {
  const query = parse(listSchema, rawQuery);
  const filter = catalogFilter(query, includeInactive);
  const sortKey = query.sort ?? (query.q ? 'relevance' : 'newest');
  const sort = sortKey === 'relevance' && query.q ? { score: { $meta: 'textScore' as const } } : SORTS[sortKey === 'relevance' ? 'newest' : sortKey];

  const [items, total] = await Promise.all([
    ProductModel.find(filter, query.q ? { score: { $meta: 'textScore' } } : {})
      .sort({ ...sort, _id: 1 }) // _id breaks ties so pages never repeat or skip items
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .lean(),
    ProductModel.countDocuments(filter),
  ]);
  return { items: items.map(toClientProduct), total, page: query.page, pages: Math.max(1, Math.ceil(total / query.limit)) };
}

productsRouter.get('/', async (req, res) => {
  res.json(await listProducts(req.query));
});

/** Data for the filter sidebar: brands and price range for a category, in one aggregation. */
productsRouter.get('/facets', async (req, res) => {
  const { category } = parse(z.object({ category: z.enum(CATEGORIES).optional() }), req.query);
  const [result] = await ProductModel.aggregate<{ brands: { _id: string; count: number }[]; price: { min: number; max: number }[] }>([
    { $match: { isActive: true, ...(category && { category }) } },
    {
      $facet: {
        brands: [{ $group: { _id: '$brand', count: { $sum: 1 } } }, { $sort: { _id: 1 } }],
        price: [{ $group: { _id: null, min: { $min: '$price' }, max: { $max: '$price' } } }],
      },
    },
  ]);
  res.json({
    brands: result.brands.map((b) => ({ name: b._id, count: b.count })),
    price: { min: result.price[0]?.min ?? 0, max: result.price[0]?.max ?? 0 },
  });
});

productsRouter.get('/:slug', async (req, res) => {
  const product = await ProductModel.findOne({ slug: req.params.slug, isActive: true }).lean();
  if (!product) throw new HttpError(404, 'Product not found');
  res.json({ product: toClientProduct(product) });
});

// ---------- Reviews ----------

productsRouter.get('/:id/reviews', async (req, res) => {
  const id = parse(objectId, req.params.id);
  const { page } = parse(z.object({ page: z.coerce.number().int().min(1).default(1) }), req.query);
  const limit = 10;
  const [items, total] = await Promise.all([
    ReviewModel.find({ product: id }).sort({ createdAt: -1, _id: 1 }).skip((page - 1) * limit).limit(limit).lean(),
    ReviewModel.countDocuments({ product: id }),
  ]);
  res.json({
    items: items.map((r) => ({ id: String(r._id), userId: String(r.user), userName: r.userName, rating: r.rating, comment: r.comment, createdAt: r.createdAt })),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
  });
});

/** Recalculate the product's average rating from its reviews (aggregation). */
async function refreshRating(productId: string) {
  const [stats] = await ReviewModel.aggregate<{ avg: number; count: number }>([
    { $match: { product: new Types.ObjectId(productId) } },
    { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } },
  ]);
  await ProductModel.updateOne({ _id: productId }, { ratingAvg: stats?.avg ?? 0, ratingCount: stats?.count ?? 0 });
}

const reviewSchema = z.object({ rating: z.number().int().min(1).max(5), comment: z.string().trim().min(3).max(1000) });

/** Create or update my review. Only customers who bought the product can review it. */
productsRouter.put('/:id/reviews', requireAuth, async (req, res) => {
  const id = parse(objectId, req.params.id);
  const body = parse(reviewSchema, req.body);
  const me = currentUser(req);
  if (!(await ProductModel.exists({ _id: id }))) throw new HttpError(404, 'Product not found');
  const bought = await OrderModel.exists({ user: me.id, 'items.product': id, status: { $in: ['paid', 'shipped', 'delivered'] } });
  if (!bought) throw new HttpError(403, 'Only customers who bought this product can review it');
  const user = await UserModel.findById(me.id);
  await ReviewModel.findOneAndUpdate(
    { product: id, user: me.id },
    { $set: { rating: body.rating, comment: body.comment, userName: user?.name ?? 'Customer' } },
    { upsert: true },
  );
  await refreshRating(id);
  res.json({ ok: true });
});

productsRouter.delete('/:id/reviews', requireAuth, async (req, res) => {
  const id = parse(objectId, req.params.id);
  await ReviewModel.deleteOne({ product: id, user: currentUser(req).id });
  await refreshRating(id);
  res.status(204).end();
});

// ---------- Admin: create / update / delete ----------

const imageSchema = z.object({
  url: z.string().regex(/^(\/api\/(uploads|static)\/|https:\/\/res\.cloudinary\.com\/)/, 'must be an uploaded image'),
  publicId: z.string().max(200).nullable().optional(),
});
const productSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().min(10).max(4000),
  category: z.enum(CATEGORIES),
  brand: z.string().trim().min(1).max(40),
  price: z.number().int().min(100, 'must be at least ₹1').max(100_000_000), // paise
  mrp: z.number().int().min(0).max(100_000_000).nullable().optional(),
  stock: z.number().int().min(0).max(100_000),
  images: z.array(imageSchema).max(6).default([]),
  isActive: z.boolean().optional(),
});

async function uniqueSlug(name: string, excludeId?: string) {
  const base = slugify(name) || 'product';
  for (let n = 1; ; n++) {
    const slug = n === 1 ? base : `${base}-${n}`;
    if (!(await ProductModel.exists({ slug, ...(excludeId && { _id: { $ne: excludeId } }) }))) return slug;
  }
}

function checkMrp(price: number, mrp: number | null | undefined) {
  if (mrp != null && mrp !== 0 && mrp < price) throw new HttpError(400, 'mrp: must be at least the price');
}

productsRouter.post('/', requireAdmin, async (req, res) => {
  const body = parse(productSchema, req.body);
  checkMrp(body.price, body.mrp);
  const product = await ProductModel.create({ ...body, slug: await uniqueSlug(body.name) });
  res.status(201).json({ product: toClientProduct(product.toObject()) });
});

productsRouter.patch('/:id', requireAdmin, async (req, res) => {
  const id = parse(objectId, req.params.id);
  const body = parse(productSchema.partial(), req.body);
  const product = await ProductModel.findById(id);
  if (!product) throw new HttpError(404, 'Product not found');
  checkMrp(body.price ?? product.price, body.mrp === undefined ? product.mrp : body.mrp);

  const removed = body.images ? product.images.filter((old) => !body.images!.some((i) => i.url === old.url)) : [];
  if (body.name && body.name !== product.name) product.slug = await uniqueSlug(body.name, id);
  product.set(body);
  await product.save();
  await Promise.all(removed.map((img) => deleteImage(img.publicId))); // clean up images that were taken off
  res.json({ product: toClientProduct(product.toObject()) });
});

/** "Delete" hides the product; old orders still point at it, so the row stays. */
productsRouter.delete('/:id', requireAdmin, async (req, res) => {
  const id = parse(objectId, req.params.id);
  const result = await ProductModel.updateOne({ _id: id }, { isActive: false });
  if (result.matchedCount === 0) throw new HttpError(404, 'Product not found');
  res.status(204).end();
});
