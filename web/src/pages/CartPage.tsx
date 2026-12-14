import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { FREE_SHIPPING_FROM, useCart, type CartLine } from '../hooks/useCart';
import { MAX_QTY } from '../store/guestCart';
import { errorMessage, formatPrice } from '../lib/format';
import { Empty, ProductImage, QuantityStepper, Spinner } from '../components/ui';

const PROBLEM_TEXT = { unavailable: 'No longer available', out_of_stock: 'Out of stock', low_stock: 'Not enough stock' } as const;

function Line({ line }: { line: CartLine }) {
  const cart = useCart();
  const [error, setError] = useState('');
  const change = async (quantity: number) => {
    setError('');
    try {
      await cart.setQuantity(line.product, quantity);
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  const { product } = line;
  return (
    <li className="flex gap-4 py-4">
      <Link to={`/products/${product.slug}`} className="shrink-0">
        <ProductImage product={product} className="h-24 w-24 rounded-xl" />
      </Link>
      <div className="flex flex-1 flex-col gap-2">
        <div className="flex justify-between gap-2">
          <Link to={`/products/${product.slug}`} className="font-medium hover:underline">
            {product.name}
          </Link>
          <span className="font-semibold">{formatPrice(product.price * line.quantity)}</span>
        </div>
        <span className="text-sm text-slate-500">{formatPrice(product.price)} each</span>
        {line.problem && (
          <p className="text-sm font-medium text-rose-600">
            {PROBLEM_TEXT[line.problem]}
            {line.problem === 'low_stock' && ` (only ${product.stock} left)`}
          </p>
        )}
        <div className="flex items-center gap-3">
          <QuantityStepper label={`Quantity of ${product.name}`} value={line.quantity} max={Math.min(MAX_QTY, Math.max(product.stock, 1))} onChange={change} disabled={cart.updating || line.problem === 'unavailable'} />
          <button className="text-sm font-medium text-rose-600 hover:underline" onClick={() => change(0)}>
            Remove
          </button>
        </div>
        {error && <p className="text-sm text-rose-600">{error}</p>}
      </div>
    </li>
  );
}

export function CartPage() {
  const cart = useCart();
  const navigate = useNavigate();
  if (cart.loading) return <Spinner />;
  if (cart.lines.length === 0) {
    return (
      <Empty emoji="🛒" title="Your cart is empty">
        <Link to="/products" className="btn-primary">
          Browse products
        </Link>
      </Empty>
    );
  }
  const toFree = FREE_SHIPPING_FROM - cart.subtotal;
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <section className="card p-5">
        <h1 className="text-2xl font-bold">Your cart</h1>
        <ul className="divide-y divide-slate-200 dark:divide-slate-800">
          {cart.lines.map((l) => (
            <Line key={l.product.id} line={l} />
          ))}
        </ul>
      </section>
      <aside className="card h-fit space-y-3 p-5" aria-label="Order summary">
        <h2 className="text-lg font-bold">Summary</h2>
        <div className="flex justify-between text-sm">
          <span>Subtotal ({cart.count} items)</span>
          <span>{formatPrice(cart.subtotal)}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span>Delivery</span>
          <span>{cart.shippingFee === 0 ? <span className="font-semibold text-emerald-600">Free</span> : formatPrice(cart.shippingFee)}</span>
        </div>
        {toFree > 0 && <p className="rounded-lg bg-brand-50 p-2 text-xs text-brand-700 dark:bg-slate-800 dark:text-brand-100">Add {formatPrice(toFree)} more for free delivery.</p>}
        <div className="flex justify-between border-t border-slate-200 pt-3 text-lg font-bold dark:border-slate-800">
          <span>Total</span>
          <span>{formatPrice(cart.total)}</span>
        </div>
        <button className="btn-primary w-full py-3" disabled={!cart.canCheckout} onClick={() => navigate(cart.signedIn ? '/checkout' : '/login?next=/checkout')}>
          {cart.signedIn ? 'Proceed to checkout' : 'Log in to check out'}
        </button>
        {!cart.canCheckout && <p className="text-xs text-rose-600">Fix the items marked in red to continue.</p>}
      </aside>
    </div>
  );
}
