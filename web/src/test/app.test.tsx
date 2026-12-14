import { describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { makeStore } from '../store';
import { shopApi } from '../store/api';
import { renderApp } from './render';
import { adminUser, API, customer, makeProduct, server, signIn } from './server';
import type { Cart, Order } from '../types';

const page = (items = [makeProduct()]) => ({ items, total: items.length, page: 1, pages: 1 });

describe('session refresh', () => {
  it('on 401, refreshes ONCE for many parallel requests, then retries them', async () => {
    signIn();
    let refreshes = 0;
    let loggedIn = false;
    server.use(
      http.post(`${API}/auth/refresh`, async () => {
        refreshes++;
        await new Promise((r) => setTimeout(r, 20));
        loggedIn = true;
        return HttpResponse.json({ user: customer });
      }),
      http.get(`${API}/orders`, () => (loggedIn ? HttpResponse.json({ items: [] }) : HttpResponse.json({ message: 'Please log in' }, { status: 401 }))),
      http.get(`${API}/cart`, () => (loggedIn ? HttpResponse.json({ items: [], subtotal: 0, shippingFee: 0, total: 0, canCheckout: false }) : HttpResponse.json({}, { status: 401 }))),
    );
    const store = makeStore();
    const [orders, cart] = await Promise.all([store.dispatch(shopApi.endpoints.myOrders.initiate()), store.dispatch(shopApi.endpoints.cart.initiate())]);
    expect(orders.data).toEqual([]);
    expect(cart.data?.total).toBe(0);
    expect(refreshes).toBe(1);
  });

  it('when the refresh fails too, the user is shown as logged out', async () => {
    signIn();
    server.use(
      http.get(`${API}/auth/me`, () => HttpResponse.json({ user: customer })),
      http.post(`${API}/auth/refresh`, () => HttpResponse.json({ message: 'Session expired' }, { status: 401 })),
      http.get(`${API}/orders`, () => HttpResponse.json({ message: 'Please log in' }, { status: 401 })),
    );
    const store = makeStore();
    await store.dispatch(shopApi.endpoints.me.initiate());
    expect(shopApi.endpoints.me.select()(store.getState()).data).toEqual(customer);
    await store.dispatch(shopApi.endpoints.myOrders.initiate());
    expect(shopApi.endpoints.me.select()(store.getState()).data).toBeNull();
  });

  it("guests (no session hint cookie) don't call the server to check the session", async () => {
    let called = false;
    server.use(http.get(`${API}/auth/me`, () => ((called = true), HttpResponse.json({}))));
    const store = makeStore();
    const res = await store.dispatch(shopApi.endpoints.me.initiate());
    expect(res.data).toBeNull();
    expect(called).toBe(false);
  });
});

describe('catalog', () => {
  it('filters live in the URL, and changing one resets to page 1', async () => {
    const seen: string[] = [];
    server.use(
      http.get(`${API}/products/facets`, () => HttpResponse.json({ brands: [{ name: 'Kaira', count: 2 }, { name: 'Northline', count: 1 }], price: { min: 59_900, max: 399_900 } })),
      http.get(`${API}/products`, ({ request }) => {
        seen.push(new URL(request.url).search);
        return HttpResponse.json(page([makeProduct({ name: 'Kaira Cotton Kurta', slug: 'kurta', brand: 'Kaira', category: 'fashion' })]));
      }),
    );
    const { router } = renderApp('/products?category=fashion&page=2');
    await screen.findByText('Kaira Cotton Kurta');
    expect(screen.getByRole('heading', { name: 'Fashion' })).toBeInTheDocument();

    await userEvent.click(await screen.findByRole('checkbox', { name: /Kaira/ }));
    await waitFor(() => expect(router.state.location.search).toBe('?category=fashion&brand=Kaira'));
    await waitFor(() => expect(seen.at(-1)).toContain('brand=Kaira'));
    expect(seen.at(-1)).toContain('page=1');
  });

  it('shows a friendly empty state', async () => {
    server.use(
      http.get(`${API}/products/facets`, () => HttpResponse.json({ brands: [], price: { min: 0, max: 0 } })),
      http.get(`${API}/products`, () => HttpResponse.json(page([]))),
    );
    renderApp('/products?q=unicorn');
    expect(await screen.findByText('No products match')).toBeInTheDocument();
  });
});

describe('guest cart → checkout', () => {
  it('a guest adds to cart; checkout sends them to login and back', async () => {
    const product = makeProduct({ stock: 2 });
    server.use(
      http.get(`${API}/products/${product.slug}`, () => HttpResponse.json({ product })),
      http.get(`${API}/products/${product.id}/reviews`, () => HttpResponse.json({ items: [], total: 0, page: 1, pages: 1 })),
    );
    const { router } = renderApp(`/products/${product.slug}`);
    await screen.findByRole('heading', { name: product.name });
    await userEvent.click(screen.getByRole('button', { name: 'Increase quantity' }));
    expect(screen.getByRole('button', { name: 'Increase quantity' })).toBeDisabled(); // only 2 in stock
    await userEvent.click(screen.getByRole('button', { name: 'Add to cart' }));
    expect(await screen.findByRole('link', { name: 'Cart, 2 items' })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('shopnest.guestCart')!)[0].quantity).toBe(2);

    await userEvent.click(screen.getByRole('link', { name: 'Cart, 2 items' }));
    expect((await screen.findAllByText('₹5,998')).length).toBeGreaterThan(0); // 2 × ₹2,999, free delivery
    await userEvent.click(screen.getByRole('button', { name: 'Log in to check out' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(router.state.location.search).toBe('?next=/checkout');
  });
});

describe('checkout + payment', () => {
  it('places the order, pays in the demo window, and the SERVER verifies before showing "paid"', async () => {
    signIn();
    const product = makeProduct();
    const cart: Cart = { items: [{ product, quantity: 1, lineTotal: 299_900, problem: null }], subtotal: 299_900, shippingFee: 0, total: 299_900, canCheckout: true };
    const order: Order = {
      id: 'o1234567890',
      items: [{ productId: product.id, name: product.name, image: '', price: 299_900, quantity: 1 }],
      shippingAddress: { fullName: 'Asha Rao', phone: '9876543210', line1: '12 MG Road', city: 'Bengaluru', state: 'Karnataka', pincode: '560001' },
      subtotal: 299_900,
      shippingFee: 0,
      total: 299_900,
      status: 'pending',
      statusHistory: [{ status: 'pending', at: '2026-12-14T10:00:00Z' }],
      paidAt: null,
      createdAt: '2026-12-14T10:00:00Z',
    };
    let verifiedWith: unknown = null;
    server.use(
      http.get(`${API}/auth/me`, () => HttpResponse.json({ user: customer })),
      http.get(`${API}/cart`, () => HttpResponse.json(cart)),
      http.post(`${API}/orders`, async ({ request }) => {
        const body = (await request.json()) as { address: { pincode: string } };
        expect(body.address.pincode).toBe('560001');
        return HttpResponse.json({ order, checkout: { provider: 'mock', providerOrderId: 'mock_order_1', amount: 299_900, currency: 'INR', keyId: null } }, { status: 201 });
      }),
      http.post(`${API}/orders/${order.id}/mock-pay`, () => HttpResponse.json({ paymentId: 'mock_pay_1', signature: 'sig' })),
      http.post(`${API}/orders/${order.id}/verify`, async ({ request }) => {
        verifiedWith = await request.json();
        return HttpResponse.json({ order: { ...order, status: 'paid' } });
      }),
      http.get(`${API}/orders/${order.id}`, () => HttpResponse.json({ order: verifiedWith ? { ...order, status: 'paid' } : order })),
    );
    const { router } = renderApp('/checkout');
    await screen.findByRole('heading', { name: 'Delivery address' });
    const fill = async (label: string, value: string) => userEvent.type(screen.getByLabelText(label), value);
    await userEvent.clear(screen.getByLabelText('Full name'));
    await fill('Full name', 'Asha Rao');
    await fill('Mobile number', '9876543210');
    await fill('Address line 1', '12 MG Road');
    await fill('City', 'Bengaluru');
    await fill('State', 'Karnataka');
    await fill('Pincode', '560001');
    await userEvent.click(screen.getByRole('button', { name: 'Pay ₹2,999' }));

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Demo payment');
    await userEvent.click(screen.getByRole('button', { name: 'Pay now' }));

    await waitFor(() => expect(router.state.location.pathname).toBe(`/orders/${order.id}`));
    expect(verifiedWith).toEqual({ paymentId: 'mock_pay_1', signature: 'sig' });
    expect(await screen.findByText('🎉 Order placed and paid!')).toBeInTheDocument();
  });
});

describe('route guards', () => {
  it('customers are sent away from /admin', async () => {
    signIn();
    server.use(
      http.get(`${API}/auth/me`, () => HttpResponse.json({ user: customer })),
      http.get(`${API}/cart`, () => HttpResponse.json({ items: [], subtotal: 0, shippingFee: 0, total: 0, canCheckout: false })),
      http.get(`${API}/products`, () => HttpResponse.json(page())),
    );
    const { router } = renderApp('/admin');
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
  });

  it('admins see the dashboard; the read-only demo admin gets a notice', async () => {
    signIn();
    server.use(
      http.get(`${API}/auth/me`, () => HttpResponse.json({ user: { ...adminUser, readOnly: true } })),
      http.get(`${API}/cart`, () => HttpResponse.json({ items: [], subtotal: 0, shippingFee: 0, total: 0, canCheckout: false })),
      http.get(`${API}/admin/stats`, () =>
        HttpResponse.json({ days: 30, revenue: 1_000_000, orders: 4, avgOrderValue: 250_000, customers: 3, byDay: [], byStatus: { pending: 0, paid: 1, shipped: 1, delivered: 2, cancelled: 0 }, topProducts: [], lowStock: [] }),
      ),
    );
    renderApp('/admin');
    expect(await screen.findByText('₹10,000')).toBeInTheDocument();
    expect(screen.getByText(/read-only demo admin/)).toBeInTheDocument();
  });
});
