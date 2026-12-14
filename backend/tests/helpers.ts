import bcrypt from 'bcryptjs';
import request from 'supertest';
import { createApp } from '../src/app';
import { ProductModel } from '../src/models/Product';
import { UserModel } from '../src/models/User';

export const app = createApp();
export const ORIGIN = 'http://localhost:5173';
export const PASSWORD = 'password123';

export const ADDRESS = { fullName: 'Asha Rao', phone: '9876543210', line1: '12 MG Road', city: 'Bengaluru', state: 'Karnataka', pincode: '560001' };

/** A logged-in browser: supertest's agent keeps cookies between requests, like a real one. */
export type Agent = ReturnType<typeof request.agent>;

export async function signUp(name = 'Asha', email = `user${Math.random().toString(36).slice(2, 8)}@test.dev`) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').set('Origin', ORIGIN).send({ name, email, password: PASSWORD });
  if (res.status !== 201) throw new Error(`signup failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { agent, user: res.body.user as { id: string; email: string } };
}

export async function admin({ readOnly = false } = {}) {
  const email = `admin${Math.random().toString(36).slice(2, 8)}@test.dev`;
  await UserModel.create({ name: 'Admin', email, passwordHash: await bcrypt.hash(PASSWORD, 4), role: 'admin', readOnly });
  const agent = request.agent(app);
  await agent.post('/api/auth/login').set('Origin', ORIGIN).send({ email, password: PASSWORD }).expect(200);
  return agent;
}

let n = 0;
export async function product(overrides: Partial<{ name: string; category: string; brand: string; price: number; stock: number; isActive: boolean; description: string; createdAt: Date }> = {}) {
  n++;
  const name = overrides.name ?? `Test Product ${n}`;
  return ProductModel.create({
    name,
    slug: `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${n}`,
    description: overrides.description ?? 'A product used in tests.',
    category: overrides.category ?? 'electronics',
    brand: overrides.brand ?? 'Testco',
    price: overrides.price ?? 50_000,
    stock: overrides.stock ?? 10,
    isActive: overrides.isActive ?? true,
    ...(overrides.createdAt && { createdAt: overrides.createdAt }),
  });
}

/** Add to cart → place order → pay with the demo provider. Returns the order id. */
export async function buy(agent: Agent, productId: string, quantity = 1) {
  await agent.put(`/api/cart/items/${productId}`).set('Origin', ORIGIN).send({ quantity }).expect(200);
  const placed = await agent.post('/api/orders').set('Origin', ORIGIN).send({ address: ADDRESS }).expect(201);
  const id = placed.body.order.id as string;
  const proof = await agent.post(`/api/orders/${id}/mock-pay`).set('Origin', ORIGIN).expect(200);
  await agent.post(`/api/orders/${id}/verify`).set('Origin', ORIGIN).send(proof.body).expect(200);
  return id;
}
