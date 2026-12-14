import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { app, admin, buy, ORIGIN, product, signUp } from './helpers';
import { ProductModel } from '../src/models/Product';

const names = (res: request.Response) => res.body.items.map((p: { name: string }) => p.name);

describe('catalog', () => {
  it('filters by category, brand, price range and stock; hides inactive products', async () => {
    await product({ name: 'Red Shirt', category: 'fashion', brand: 'Kaira', price: 80_000 });
    await product({ name: 'Blue Shirt', category: 'fashion', brand: 'Urbanloom', price: 120_000 });
    await product({ name: 'Old Shirt', category: 'fashion', brand: 'Kaira', price: 90_000, isActive: false });
    await product({ name: 'Sold Out Shirt', category: 'fashion', brand: 'Kaira', price: 85_000, stock: 0 });
    await product({ name: 'Lamp', category: 'home', price: 80_000 });

    expect(names(await request(app).get('/api/products?category=fashion&sort=price_asc'))).toEqual(['Red Shirt', 'Sold Out Shirt', 'Blue Shirt']);
    expect(names(await request(app).get('/api/products?brand=Kaira&inStock=true'))).toEqual(['Red Shirt']);
    expect(names(await request(app).get('/api/products?minPrice=100000'))).toEqual(['Blue Shirt']);
  });

  it('searches by text, best match first', async () => {
    await product({ name: 'Wireless Headphones', description: 'Great sound.' });
    await product({ name: 'Phone Stand', description: 'Holds your phone. Works with headphones cable management.' });
    await product({ name: 'Coffee Mug', description: 'Ceramic.' });
    const res = await request(app).get('/api/products?q=headphones');
    expect(names(res)).toEqual(['Wireless Headphones', 'Phone Stand']);
  });

  it('paginates without repeating or skipping items', async () => {
    const created = new Date('2026-01-01');
    for (let i = 0; i < 7; i++) await product({ name: `Same Time ${i}`, createdAt: created }); // identical sort keys
    const seen: string[] = [];
    for (let page = 1; page <= 3; page++) {
      const res = await request(app).get(`/api/products?limit=3&page=${page}`);
      expect(res.body.total).toBe(7);
      expect(res.body.pages).toBe(3);
      seen.push(...names(res));
    }
    expect(new Set(seen).size).toBe(7);
  });

  it('rejects bad query values instead of guessing', async () => {
    expect((await request(app).get('/api/products?sort=cheapest')).status).toBe(400);
    expect((await request(app).get('/api/products?limit=1000')).status).toBe(400);
  });

  it('returns brand + price facets for the filter sidebar', async () => {
    await product({ category: 'home', brand: 'Hearth', price: 70_000 });
    await product({ category: 'home', brand: 'Hearth', price: 300_000 });
    await product({ category: 'home', brand: 'Leafy', price: 90_000 });
    const res = await request(app).get('/api/products/facets?category=home');
    expect(res.body).toEqual({ brands: [{ name: 'Hearth', count: 2 }, { name: 'Leafy', count: 1 }], price: { min: 70_000, max: 300_000 } });
  });
});

describe('admin product management', () => {
  const body = { name: 'Desk Lamp', description: 'A warm LED desk lamp.', category: 'home', brand: 'Lumen', price: 129_900, mrp: 199_900, stock: 5, images: [] };

  it('creates a product with a unique slug, updates and hides it', async () => {
    const adminAgent = await admin();
    const a = await adminAgent.post('/api/products').set('Origin', ORIGIN).send(body);
    const b = await adminAgent.post('/api/products').set('Origin', ORIGIN).send(body);
    expect(a.status).toBe(201);
    expect(a.body.product.slug).toBe('desk-lamp');
    expect(b.body.product.slug).toBe('desk-lamp-2');

    const updated = await adminAgent.patch(`/api/products/${a.body.product.id}`).set('Origin', ORIGIN).send({ price: 99_900 });
    expect(updated.body.product.price).toBe(99_900);

    await adminAgent.delete(`/api/products/${a.body.product.id}`).set('Origin', ORIGIN).expect(204);
    expect((await request(app).get('/api/products/desk-lamp')).status).toBe(404);
    expect((await ProductModel.findById(a.body.product.id))!.isActive).toBe(false); // kept for old orders
  });

  it('validates prices: MRP can not be below the price', async () => {
    const adminAgent = await admin();
    const res = await adminAgent.post('/api/products').set('Origin', ORIGIN).send({ ...body, mrp: 100 });
    expect(res.status).toBe(400);
  });

  it('only accepts images that were uploaded through the API', async () => {
    const adminAgent = await admin();
    const res = await adminAgent.post('/api/products').set('Origin', ORIGIN).send({ ...body, images: [{ url: 'https://evil.example/x.png' }] });
    expect(res.status).toBe(400);
  });
});

describe('image upload', () => {
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0f01f0005000201a5f8b8fa0000000049454e44ae426082', 'hex');

  it('stores a real image and serves it back', async () => {
    const adminAgent = await admin();
    const res = await adminAgent.post('/api/uploads').set('Origin', ORIGIN).attach('image', png, { filename: 'dot.png', contentType: 'image/png' });
    expect(res.status).toBe(201);
    expect(res.body.url).toMatch(/^\/api\/uploads\/.+\.png$/);
    const file = await request(app).get(res.body.url);
    expect(file.status).toBe(200);
  });

  it('rejects a file that only pretends to be an image', async () => {
    const adminAgent = await admin();
    const fake = Buffer.from('<svg onload="alert(1)"></svg>');
    const res = await adminAgent.post('/api/uploads').set('Origin', ORIGIN).attach('image', fake, { filename: 'x.png', contentType: 'image/png' });
    expect(res.status).toBe(400);
  });

  it('customers can not upload', async () => {
    const { agent } = await signUp();
    const res = await agent.post('/api/uploads').set('Origin', ORIGIN).attach('image', png, { filename: 'dot.png', contentType: 'image/png' });
    expect(res.status).toBe(403);
  });
});

describe('reviews', () => {
  it('only buyers can review; one review per customer; rating average updates', async () => {
    const p = await product();
    const { agent: buyer } = await signUp('Asha');
    const { agent: stranger } = await signUp('Bo');

    const notBought = await stranger.put(`/api/products/${p.id}/reviews`).set('Origin', ORIGIN).send({ rating: 1, comment: 'Never bought it' });
    expect(notBought.status).toBe(403);

    await buy(buyer, p.id);
    await buyer.put(`/api/products/${p.id}/reviews`).set('Origin', ORIGIN).send({ rating: 5, comment: 'Loved it' }).expect(200);
    await buyer.put(`/api/products/${p.id}/reviews`).set('Origin', ORIGIN).send({ rating: 3, comment: 'Changed my mind' }).expect(200);

    const list = await request(app).get(`/api/products/${p.id}/reviews`);
    expect(list.body.total).toBe(1);
    expect(list.body.items[0]).toMatchObject({ userName: 'Asha', rating: 3, comment: 'Changed my mind' });
    const refreshed = await request(app).get(`/api/products/${p.slug}`);
    expect(refreshed.body.product).toMatchObject({ ratingAvg: 3, ratingCount: 1 });
  });
});
