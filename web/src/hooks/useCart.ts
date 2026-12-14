import { useCallback, useMemo } from 'react';
import { useCartQuery, useMeQuery, useSetCartItemMutation } from '../store/api';
import { guestCart, type GuestLine } from '../store/guestCart';
import { useAppDispatch, useAppSelector } from '../store';
import type { CartProblem, Product } from '../types';

// Same rule as the server (the server's numbers are the ones charged).
export const FREE_SHIPPING_FROM = 99_900;
export const SHIPPING_FEE = 4_900;
export const shippingFor = (subtotal: number) => (subtotal === 0 || subtotal >= FREE_SHIPPING_FROM ? 0 : SHIPPING_FEE);

export interface CartLine {
  product: GuestLine['product'] & Partial<Product>;
  quantity: number;
  problem: CartProblem;
}

/**
 * One cart API for the whole app: the server cart when signed in, the browser (guest) cart
 * otherwise. Pages don't need to know which one they're showing.
 */
export function useCart() {
  const me = useMeQuery();
  const signedIn = Boolean(me.data);
  const server = useCartQuery(undefined, { skip: !signedIn });
  const guestLines = useAppSelector((s) => s.guestCart.lines);
  const [setServerItem, setState] = useSetCartItemMutation();
  const dispatch = useAppDispatch();

  const lines: CartLine[] = useMemo(() => {
    if (signedIn) return server.data?.items.map((i) => ({ product: i.product, quantity: i.quantity, problem: i.problem })) ?? [];
    return guestLines.map((l) => ({ ...l, problem: l.product.stock === 0 ? 'out_of_stock' : l.product.stock < l.quantity ? 'low_stock' : null }));
  }, [signedIn, server.data, guestLines]);

  const subtotal = signedIn ? (server.data?.subtotal ?? 0) : lines.reduce((s, l) => s + l.product.price * l.quantity, 0);
  const shippingFee = signedIn ? (server.data?.shippingFee ?? 0) : shippingFor(subtotal);

  /** Set a product's quantity (0 removes it). Rejects with the server's message, e.g. "Only 2 left". */
  const setQuantity = useCallback(
    async (product: GuestLine['product'], quantity: number) => {
      if (signedIn) {
        await setServerItem({ productId: product.id, quantity }).unwrap();
      } else {
        dispatch(guestCart.setQuantity({ product: { id: product.id, name: product.name, slug: product.slug, price: product.price, stock: product.stock, images: product.images }, quantity }));
      }
    },
    [signedIn, setServerItem, dispatch],
  );

  return {
    signedIn,
    loading: me.isLoading || (signedIn && server.isLoading),
    updating: setState.isLoading,
    lines,
    count: lines.reduce((n, l) => n + l.quantity, 0),
    subtotal,
    shippingFee,
    total: subtotal + shippingFee,
    canCheckout: lines.length > 0 && lines.every((l) => !l.problem),
    quantityOf: (productId: string) => lines.find((l) => l.product.id === productId)?.quantity ?? 0,
    setQuantity,
  };
}
