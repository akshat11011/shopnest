import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { Product } from '../types';

/**
 * Visitors can shop before logging in. Their cart lives in the browser (localStorage) with a
 * snapshot of each product for display. On login it is merged into the server cart, and the
 * server re-checks prices and stock, so this copy is never trusted for money.
 */
export interface GuestLine {
  product: Pick<Product, 'id' | 'name' | 'slug' | 'price' | 'stock' | 'images'>;
  quantity: number;
}

export const MAX_QTY = 10;
const KEY = 'shopnest.guestCart';

export function loadGuestCart(): GuestLine[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(raw) ? raw.filter((l) => l?.product?.id && Number.isInteger(l.quantity)) : [];
  } catch {
    return [];
  }
}

export function saveGuestCart(lines: GuestLine[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(lines));
  } catch {
    // storage full or blocked: the cart just won't survive a reload
  }
}

const slice = createSlice({
  name: 'guestCart',
  initialState: { lines: [] as GuestLine[] },
  reducers: {
    setQuantity(state, action: PayloadAction<{ product: GuestLine['product']; quantity: number }>) {
      const { product, quantity } = action.payload;
      const capped = Math.max(0, Math.min(quantity, MAX_QTY, product.stock));
      const i = state.lines.findIndex((l) => l.product.id === product.id);
      if (capped === 0) {
        if (i >= 0) state.lines.splice(i, 1);
      } else if (i >= 0) {
        state.lines[i] = { product, quantity: capped };
      } else {
        state.lines.push({ product, quantity: capped });
      }
    },
    clear(state) {
      state.lines = [];
    },
    hydrate(state, action: PayloadAction<GuestLine[]>) {
      state.lines = action.payload;
    },
  },
});

export const guestCart = slice.actions;
export const guestCartReducer = slice.reducer;
