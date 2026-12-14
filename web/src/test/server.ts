import { setupServer } from 'msw/node';
import type { Product, User } from '../types';

/** A fake API for component tests (Mock Service Worker intercepts fetch). Each test adds its handlers. */
export const server = setupServer();

export const API = `${window.location.origin}/api`;

export const customer: User = { id: 'u1', name: 'Asha Rao', email: 'asha@test.dev', role: 'customer', readOnly: false };
export const adminUser: User = { ...customer, id: 'a1', name: 'Admin', role: 'admin' };

export function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'p1',
    name: 'Auralux Wireless Headphones',
    slug: 'auralux-wireless-headphones',
    description: 'Over-ear headphones.',
    category: 'electronics',
    brand: 'Auralux',
    price: 299_900,
    mrp: 499_900,
    stock: 10,
    images: [],
    ratingAvg: 4.5,
    ratingCount: 2,
    isActive: true,
    ...overrides,
  };
}

/** Pretend the browser has a session (the hint cookie the API sets at login). */
export const signIn = () => {
  document.cookie = 'sn_session=1; path=/';
};
