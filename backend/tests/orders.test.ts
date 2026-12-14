import { describe, expect, it } from 'vitest';
import { admin, ADDRESS, buy, ORIGIN, product, signUp } from './helpers';
import { ProductModel } from '../src/models/Product';
import { OrderModel } from '../src/models/Order';
import { expireStaleOrders } from '../src/services/orders';
import { signatureMatches } from '../src/services/payments';

const stockOf = async (id: string) => (await ProductModel.findById(id))!.stock;

describe('cart', () => {
  it('adds, updates and removes items; totals and shipping are calculated on the server', async () => {
    const cheap = await product({ price: 30_000 });
    const pricey = await product({ price: 80_000 });
    const { agent } = await signUp();

    let cart = (await agent.put(`/api/cart/items/${cheap.id}`).set('Origin', ORIGIN).send({ quantity: 2 })).body;
    expect(cart).toMatchObject({ subtotal: 60_000, shippingFee: 4_900, total: 64_900, canCheckout: true });

    cart = (await agent.put(`/api/cart/items/${pricey.id}`).set('Origin', ORIGIN).send({ quantity: 1 })).body;
    expect(cart).toMatchObject({ subtotal: 140_000, shippingFee: 0 }); // free shipping from ₹999

    cart = (await agent.put(`/api/cart/items/${cheap.id}`).set('Origin', ORIGIN).send({ quantity: 0 })).body;
    expect(cart.items).toHaveLength(1);
  });

  it('will not add more than is in stock', async () => {
    const p = await product({ stock: 2 });
    const { agent } = await signUp();
    const res = await agent.put(`/api/cart/items/${p.id}`).set('Origin', ORIGIN).send({ quantity: 3 });
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/Only 2 left/);
  });

  it('merges a guest cart after login, capped by stock', async () => {
    const a = await product({ stock: 3 });
    const b = await product({ stock: 0 });
    const { agent } = await signUp();
    await agent.put(`/api/cart/items/${a.id}`).set('Origin', ORIGIN).send({ quantity: 2 });
    const res = await agent.post('/api/cart/merge').set('Origin', ORIGIN).send({ items: [{ productId: a.id, quantity: 2 }, { productId: b.id, quantity: 1 }] });
    expect(res.body.items.map((i: { quantity: number }) => i.quantity)).toEqual([3]); // 2 + 2 capped at stock 3; sold-out item skipped
  });

  it('flags lines that went out of stock after being added', async () => {
    const p = await product({ stock: 5 });
    const { agent } = await signUp();
    await agent.put(`/api/cart/items/${p.id}`).set('Origin', ORIGIN).send({ quantity: 4 });
    await ProductModel.updateOne({ _id: p.id }, { stock: 1 });
    const cart = (await agent.get('/api/cart')).body;
    expect(cart.items[0].problem).toBe('low_stock');
    expect(cart.canCheckout).toBe(false);
  });
});

describe('placing orders', () => {
  it('reserves stock, snapshots prices, empties the cart', async () => {
    const p = await product({ price: 50_000, stock: 5 });
    const { agent } = await signUp();
    await agent.put(`/api/cart/items/${p.id}`).set('Origin', ORIGIN).send({ quantity: 2 });
    const res = await agent.post('/api/orders').set('Origin', ORIGIN).send({ address: ADDRESS });
    expect(res.status).toBe(201);
    expect(res.body.order).toMatchObject({ status: 'pending', subtotal: 100_000, shippingFee: 0, total: 100_000 });
    expect(res.body.checkout).toMatchObject({ provider: 'mock', amount: 100_000, currency: 'INR' });
    expect(await stockOf(p.id)).toBe(3);
    expect((await agent.get('/api/cart')).body.items).toHaveLength(0);

    // Later price changes don't touch the order.
    await ProductModel.updateOne({ _id: p.id }, { price: 1 });
    expect((await agent.get(`/api/orders/${res.body.order.id}`)).body.order.items[0].price).toBe(50_000);
  });

  it('never oversells: two buyers race for the last item, exactly one wins', async () => {
    const p = await product({ stock: 1 });
    const a = await signUp('Ana');
    const b = await signUp('Ben');
    for (const { agent } of [a, b]) await agent.put(`/api/cart/items/${p.id}`).set('Origin', ORIGIN).send({ quantity: 1 });

    const results = await Promise.all([a, b].map(({ agent }) => agent.post('/api/orders').set('Origin', ORIGIN).send({ address: ADDRESS })));
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await stockOf(p.id)).toBe(0);
  });

  it('rolls back everything if any item fails (no half-placed orders)', async () => {
    const ok = await product({ stock: 5 });
    const scarce = await product({ stock: 1 });
    const { agent } = await signUp();
    await agent.put(`/api/cart/items/${ok.id}`).set('Origin', ORIGIN).send({ quantity: 2 });
    await agent.put(`/api/cart/items/${scarce.id}`).set('Origin', ORIGIN).send({ quantity: 1 });
    await ProductModel.updateOne({ _id: scarce.id }, { stock: 0 }); // sold elsewhere meanwhile

    const res = await agent.post('/api/orders').set('Origin', ORIGIN).send({ address: ADDRESS });
    expect(res.status).toBe(409);
    expect(await stockOf(ok.id)).toBe(5); // the first item's reservation was undone
    expect(await OrderModel.countDocuments()).toBe(0);
    expect((await agent.get('/api/cart')).body.items).toHaveLength(2); // cart kept
  });

  it('validates the address', async () => {
    const p = await product();
    const { agent } = await signUp();
    await agent.put(`/api/cart/items/${p.id}`).set('Origin', ORIGIN).send({ quantity: 1 });
    const res = await agent.post('/api/orders').set('Origin', ORIGIN).send({ address: { ...ADDRESS, pincode: '12345' } });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/pincode/);
  });
});

describe('payments', () => {
  it('marks the order paid only with a valid signature for THIS order', async () => {
    const p = await product();
    const { agent } = await signUp();
    await agent.put(`/api/cart/items/${p.id}`).set('Origin', ORIGIN).send({ quantity: 1 });
    const id = (await agent.post('/api/orders').set('Origin', ORIGIN).send({ address: ADDRESS })).body.order.id;
    const proof = (await agent.post(`/api/orders/${id}/mock-pay`).set('Origin', ORIGIN)).body;

    const forged = await agent.post(`/api/orders/${id}/verify`).set('Origin', ORIGIN).send({ ...proof, signature: 'f'.repeat(64) });
    expect(forged.status).toBe(400);

    const ok = await agent.post(`/api/orders/${id}/verify`).set('Origin', ORIGIN).send(proof);
    expect(ok.body.order.status).toBe('paid');
    const again = await agent.post(`/api/orders/${id}/verify`).set('Origin', ORIGIN).send(proof);
    expect(again.status).toBe(200); // confirming the same payment twice is harmless
  });

  it("a payment for one order can't be replayed on another", async () => {
    const p = await product({ stock: 5 });
    const { agent } = await signUp();
    await agent.put(`/api/cart/items/${p.id}`).set('Origin', ORIGIN).send({ quantity: 1 });
    const first = (await agent.post('/api/orders').set('Origin', ORIGIN).send({ address: ADDRESS })).body.order.id;
    await agent.put(`/api/cart/items/${p.id}`).set('Origin', ORIGIN).send({ quantity: 1 });
    const second = (await agent.post('/api/orders').set('Origin', ORIGIN).send({ address: ADDRESS })).body.order.id;

    const proofForFirst = (await agent.post(`/api/orders/${first}/mock-pay`).set('Origin', ORIGIN)).body;
    const replay = await agent.post(`/api/orders/${second}/verify`).set('Origin', ORIGIN).send(proofForFirst);
    expect(replay.status).toBe(400);
  });

  it('signature check matches the Razorpay formula: HMAC-SHA256(order_id|payment_id, secret)', () => {
    // Reference value from OpenSSL: printf 'order_1|pay_1' | openssl dgst -sha256 -hmac secret
    const real = '52115a0d3400de9e86aade1f1b6eba9e8974604f4e267a9e9a16633a4c8dd2cb';
    expect(signatureMatches('secret', { providerOrderId: 'order_1', paymentId: 'pay_1', signature: real })).toBe(true);
    expect(signatureMatches('secret', { providerOrderId: 'order_2', paymentId: 'pay_1', signature: real })).toBe(false);
    expect(signatureMatches('other-secret', { providerOrderId: 'order_1', paymentId: 'pay_1', signature: real })).toBe(false);
    expect(signatureMatches('secret', { providerOrderId: 'order_1', paymentId: 'pay_1', signature: 'short' })).toBe(false);
  });

  it("other customers can't see, pay or cancel my order", async () => {
    const p = await product();
    const { agent: mine } = await signUp('Me');
    const { agent: other } = await signUp('Other');
    await mine.put(`/api/cart/items/${p.id}`).set('Origin', ORIGIN).send({ quantity: 1 });
    const id = (await mine.post('/api/orders').set('Origin', ORIGIN).send({ address: ADDRESS })).body.order.id;
    expect((await other.get(`/api/orders/${id}`)).status).toBe(404);
    expect((await other.post(`/api/orders/${id}/mock-pay`).set('Origin', ORIGIN)).status).toBe(404);
    expect((await other.post(`/api/orders/${id}/cancel`).set('Origin', ORIGIN)).status).toBe(404);
  });
});

describe('order lifecycle', () => {
  it('cancelling returns the stock exactly once', async () => {
    const p = await product({ stock: 5 });
    const { agent } = await signUp();
    const id = await buy(agent, p.id, 2);
    expect(await stockOf(p.id)).toBe(3);
    const [a, b] = await Promise.all([1, 2].map(() => agent.post(`/api/orders/${id}/cancel`).set('Origin', ORIGIN)));
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(await stockOf(p.id)).toBe(5);
  });

  it('admin moves orders forward only along allowed steps', async () => {
    const p = await product();
    const { agent } = await signUp();
    const id = await buy(agent, p.id);
    const adminAgent = await admin();
    const set = (status: string) => adminAgent.patch(`/api/admin/orders/${id}`).set('Origin', ORIGIN).send({ status });

    expect((await set('delivered')).status).toBe(409); // can't skip "shipped"
    expect((await set('shipped')).body.order.status).toBe('shipped');
    expect((await set('cancelled')).status).toBe(409); // too late to cancel
    const done = await set('delivered');
    expect(done.body.order.statusHistory.map((h: { status: string }) => h.status)).toEqual(['pending', 'paid', 'shipped', 'delivered']);
    expect((await agent.post(`/api/orders/${id}/cancel`).set('Origin', ORIGIN)).status).toBe(409);
  });

  it('unpaid orders expire and release their stock', async () => {
    const p = await product({ stock: 4 });
    const { agent } = await signUp();
    await agent.put(`/api/cart/items/${p.id}`).set('Origin', ORIGIN).send({ quantity: 3 });
    const id = (await agent.post('/api/orders').set('Origin', ORIGIN).send({ address: ADDRESS })).body.order.id;
    expect(await stockOf(p.id)).toBe(1);

    expect(await expireStaleOrders(new Date())).toBe(0); // too fresh
    expect(await expireStaleOrders(new Date(Date.now() + 31 * 60_000))).toBe(1);
    expect(await stockOf(p.id)).toBe(4);
    expect((await agent.get(`/api/orders/${id}`)).body.order.status).toBe('cancelled');
  });
});

describe('admin dashboard', () => {
  it('reports revenue, top products and status counts from paid orders only', async () => {
    const a = await product({ name: 'Alpha', price: 100_000, stock: 50 });
    const b = await product({ name: 'Beta', price: 20_000, stock: 3 });
    const { agent } = await signUp();
    await buy(agent, a.id, 2); // ₹2000, free shipping
    await buy(agent, b.id, 1); // ₹200 + ₹49 shipping
    await agent.put(`/api/cart/items/${a.id}`).set('Origin', ORIGIN).send({ quantity: 1 });
    await agent.post('/api/orders').set('Origin', ORIGIN).send({ address: ADDRESS }); // pending: not revenue

    const stats = (await (await admin()).get('/api/admin/stats?days=7')).body;
    expect(stats).toMatchObject({ revenue: 224_900, orders: 2, customers: 1 });
    expect(stats.byStatus).toMatchObject({ paid: 2, pending: 1 });
    expect(stats.topProducts[0]).toMatchObject({ name: 'Alpha', units: 2, revenue: 200_000 });
    expect(stats.byDay).toHaveLength(7);
    expect(stats.byDay.at(-1).revenue).toBe(224_900);
    expect(stats.lowStock.map((p: { name: string }) => p.name)).toEqual(['Beta']);
  });
});
