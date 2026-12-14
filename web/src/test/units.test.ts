import { describe, expect, it } from 'vitest';
import { discountPercent, formatPrice, rupeesToPaise } from '../lib/format';
import { safeNext } from '../lib/safeNext';
import { guestCart, guestCartReducer, MAX_QTY } from '../store/guestCart';
import { shippingFor } from '../hooks/useCart';
import { makeProduct } from './server';

describe('money', () => {
  it('formats paise as rupees with Indian digit grouping', () => {
    expect(formatPrice(129_900)).toBe('₹1,299');
    expect(formatPrice(10_000_000)).toBe('₹1,00,000');
    expect(formatPrice(9_950)).toBe('₹99.5');
  });

  it('parses what an admin types into paise, without float errors', () => {
    expect(rupeesToPaise('1,299.99')).toBe(129_999);
    expect(rupeesToPaise('₹ 0.29')).toBe(29); // 0.29 * 100 = 28.999… in floating point
    expect(rupeesToPaise('abc')).toBeNull();
    expect(rupeesToPaise('-5')).toBeNull();
  });

  it('only shows a discount when the MRP is higher', () => {
    expect(discountPercent(299_900, 499_900)).toBe(40);
    expect(discountPercent(500, 500)).toBeNull();
    expect(discountPercent(500, null)).toBeNull();
  });

  it('delivery is free from ₹999', () => {
    expect(shippingFor(0)).toBe(0);
    expect(shippingFor(99_899)).toBe(4_900);
    expect(shippingFor(99_900)).toBe(0);
  });
});

describe('safeNext (no open redirects after login)', () => {
  it.each([
    ['/checkout', '/checkout'],
    ['/orders/abc?x=1', '/orders/abc?x=1'],
    ['https://evil.example', '/'],
    ['//evil.example', '/'],
    ['/\\evil.example', '/'],
    [null, '/'],
  ])('%s → %s', (input, expected) => {
    expect(safeNext(input)).toBe(expected);
  });
});

describe('guest cart', () => {
  const product = makeProduct({ stock: 3 });
  const set = (state: ReturnType<typeof guestCartReducer>, quantity: number) => guestCartReducer(state, guestCart.setQuantity({ product, quantity }));

  it('adds, updates and removes lines', () => {
    let state = set({ lines: [] }, 2);
    expect(state.lines).toEqual([{ product, quantity: 2 }]);
    state = set(state, 1);
    expect(state.lines[0].quantity).toBe(1);
    state = set(state, 0);
    expect(state.lines).toEqual([]);
  });

  it('never goes above stock or the per-item limit', () => {
    expect(set({ lines: [] }, 50).lines[0].quantity).toBe(3);
    const plenty = makeProduct({ stock: 100 });
    expect(guestCartReducer({ lines: [] }, guestCart.setQuantity({ product: plenty, quantity: 50 })).lines[0].quantity).toBe(MAX_QTY);
  });
});
