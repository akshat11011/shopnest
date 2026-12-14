import bcrypt from 'bcryptjs';
import { CartModel } from './models/Cart';
import { OrderModel } from './models/Order';
import { ProductModel, slugify } from './models/Product';
import { RefreshTokenModel } from './models/RefreshToken';
import { ReviewModel } from './models/Review';
import { UserModel } from './models/User';
import { DEMO_ADMIN, DEMO_CUSTOMER, DEMO_PASSWORD, SEED_PRODUCTS, SEED_REVIEWS } from './seedData';

const rupees = (r: number) => Math.round(r * 100);

/** Tiny deterministic random generator, so every seed produces the same demo data. */
function rng(seed: number) {
  return () => {
    seed = (seed * 1103515245 + 12345) % 2 ** 31;
    return seed / 2 ** 31;
  };
}

/**
 * Fills the database with the demo catalog, demo accounts and a month of past orders
 * (so the admin dashboard has data). `reset` wipes existing data first; otherwise it only
 * seeds an empty database.
 */
export async function seedDatabase({ reset = false, quiet = false } = {}) {
  const log = (msg: string) => !quiet && console.log(msg);
  if (!reset && (await ProductModel.estimatedDocumentCount()) > 0) {
    log('[seed] database already has products: skipped (use --reset to wipe and re-seed)');
    return;
  }
  if (reset) {
    await Promise.all([
      ProductModel.deleteMany({}),
      UserModel.deleteMany({}),
      OrderModel.deleteMany({}),
      CartModel.deleteMany({}),
      ReviewModel.deleteMany({}),
      RefreshTokenModel.deleteMany({}),
    ]);
  }

  const now = Date.now();
  const products = await ProductModel.insertMany(
    SEED_PRODUCTS.map((p, i) => ({
      name: p.name,
      slug: slugify(p.name),
      description: p.description,
      category: p.category,
      brand: p.brand,
      price: rupees(p.price),
      mrp: p.mrp ? rupees(p.mrp) : undefined,
      stock: p.stock,
      images: [{ url: `/api/static/products/${slugify(p.name)}.svg`, publicId: null }],
      createdAt: new Date(now - i * 3_600_000), // spread out so "newest" has a stable order
    })),
  );

  const hash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const [customer] = await UserModel.insertMany([
    { ...DEMO_CUSTOMER, passwordHash: hash, role: 'customer' },
    { ...DEMO_ADMIN, passwordHash: hash, role: 'admin', readOnly: true },
  ]);
  // Optional real admin for whoever runs the shop (never commit this password).
  if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
    await UserModel.create({ name: 'Store Admin', email: process.env.ADMIN_EMAIL.toLowerCase(), passwordHash: await bcrypt.hash(process.env.ADMIN_PASSWORD, 10), role: 'admin' });
    log(`[seed] admin account created for ${process.env.ADMIN_EMAIL}`);
  }
  const shoppers = await UserModel.insertMany(
    ['Aarav Sharma', 'Diya Patel', 'Kabir Singh', 'Ananya Rao', 'Vihaan Gupta', 'Ishita Nair'].map((name) => ({
      name,
      email: `${slugify(name).replace('-', '.')}@example.com`,
      passwordHash: hash,
      role: 'customer',
    })),
  );

  // A month of past orders for the dashboard. They are history, so stock isn't touched.
  const rand = rng(42);
  const buyable = products.filter((p) => p.stock > 0);
  const orders = [];
  const reviewed = new Set<string>();
  const reviews = [];
  for (let i = 0; i < 70; i++) {
    const user = shoppers[Math.floor(rand() * shoppers.length)];
    const lines = new Map<string, { product: (typeof buyable)[number]; quantity: number }>();
    const count = 1 + Math.floor(rand() * 3);
    for (let k = 0; k < count; k++) {
      const product = buyable[Math.floor(rand() * buyable.length)];
      lines.set(String(product._id), { product, quantity: 1 + Math.floor(rand() * 2) });
    }
    const items = [...lines.values()].map(({ product, quantity }) => ({ product: product._id, name: product.name, image: product.images[0]?.url, price: product.price, quantity }));
    const subtotal = items.reduce((s, it) => s + it.price * it.quantity, 0);
    const shippingFee = subtotal >= 99_900 ? 0 : 4_900;
    const daysAgo = Math.floor(rand() * 30);
    const createdAt = new Date(now - daysAgo * 86_400_000 - Math.floor(rand() * 36_000_000));
    const status = daysAgo > 6 ? (rand() < 0.9 ? 'delivered' : 'cancelled') : daysAgo > 2 ? 'shipped' : 'paid';
    const history = ['pending', ...(status === 'cancelled' ? ['cancelled'] : ['paid', ...(status !== 'paid' ? ['shipped'] : []), ...(status === 'delivered' ? ['delivered'] : [])])];
    orders.push({
      user: user._id,
      items,
      shippingAddress: { fullName: user.name, phone: '9876543210', line1: '12, MG Road', city: 'Bengaluru', state: 'Karnataka', pincode: '560001' },
      subtotal,
      shippingFee,
      total: subtotal + shippingFee,
      status,
      statusHistory: history.map((s, n) => ({ status: s, at: new Date(createdAt.getTime() + n * 86_400_000) })),
      payment: status === 'cancelled' ? undefined : { provider: 'mock', providerOrderId: `seed_order_${i}`, paymentId: `seed_pay_${i}`, paidAt: createdAt },
      createdAt,
      updatedAt: createdAt,
    });
    if (status === 'delivered') {
      for (const it of items) {
        const key = `${user._id}:${it.product}`;
        if (reviewed.has(key) || rand() < 0.4) continue;
        reviewed.add(key);
        reviews.push({ product: it.product, user: user._id, userName: user.name, rating: rand() < 0.75 ? 4 + Math.round(rand()) : 3, comment: SEED_REVIEWS[Math.floor(rand() * SEED_REVIEWS.length)], createdAt });
      }
    }
  }
  // insertMany with timestamps off keeps our back-dated createdAt values.
  await OrderModel.insertMany(orders, { timestamps: false } as never);
  await ReviewModel.insertMany(reviews);

  // Rating averages from the reviews, in one aggregation.
  const stats = await ReviewModel.aggregate<{ _id: unknown; avg: number; count: number }>([{ $group: { _id: '$product', avg: { $avg: '$rating' }, count: { $sum: 1 } } }]);
  await ProductModel.bulkWrite(stats.map((s) => ({ updateOne: { filter: { _id: s._id }, update: { $set: { ratingAvg: s.avg, ratingCount: s.count } } } })));

  log(`[seed] ${products.length} products, ${orders.length} past orders, ${reviews.length} reviews`);
  log(`[seed] demo logins: ${DEMO_CUSTOMER.email} / ${DEMO_ADMIN.email} (read-only admin), password ${DEMO_PASSWORD}`);
  return { customerId: String(customer._id) };
}
