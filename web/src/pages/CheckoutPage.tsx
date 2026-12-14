import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { useMeQuery, usePlaceOrderMutation } from '../store/api';
import { useCart } from '../hooks/useCart';
import { usePayment } from '../hooks/usePayment';
import { errorMessage, formatPrice } from '../lib/format';
import type { Address } from '../types';
import { Empty, Spinner } from '../components/ui';

const ADDRESS_KEY = 'shopnest.lastAddress';

const FIELDS: { name: keyof Address; label: string; autoComplete: string; pattern?: string; hint?: string; optional?: boolean; inputMode?: 'numeric' | 'tel' }[] = [
  { name: 'fullName', label: 'Full name', autoComplete: 'name' },
  { name: 'phone', label: 'Mobile number', autoComplete: 'tel-national', pattern: '[6-9][0-9]{9}', hint: '10-digit mobile number', inputMode: 'tel' },
  { name: 'line1', label: 'Address line 1', autoComplete: 'address-line1' },
  { name: 'line2', label: 'Address line 2 (optional)', autoComplete: 'address-line2', optional: true },
  { name: 'city', label: 'City', autoComplete: 'address-level2' },
  { name: 'state', label: 'State', autoComplete: 'address-level1' },
  { name: 'pincode', label: 'Pincode', autoComplete: 'postal-code', pattern: '[1-9][0-9]{5}', hint: '6 digits', inputMode: 'numeric' },
];

function savedAddress(name: string): Address {
  try {
    const a = JSON.parse(localStorage.getItem(ADDRESS_KEY) ?? 'null');
    if (a && typeof a === 'object') return a;
  } catch {
    // ignore
  }
  return { fullName: name, phone: '', line1: '', line2: '', city: '', state: '', pincode: '' };
}

export function CheckoutPage() {
  const { data: user } = useMeQuery();
  const cart = useCart();
  const navigate = useNavigate();
  const [address, setAddress] = useState<Address>(() => savedAddress(user?.name ?? ''));
  const [placeOrder, placing] = usePlaceOrderMutation();
  const { pay, dialog } = usePayment();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (cart.loading) return <Spinner />;
  if (cart.lines.length === 0 && !busy) {
    return (
      <Empty emoji="🛒" title="Nothing to check out">
        <Link to="/products" className="btn-primary">
          Browse products
        </Link>
      </Empty>
    );
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      localStorage.setItem(ADDRESS_KEY, JSON.stringify(address));
      // 1. Server creates the order (prices from the database, stock reserved).
      const { order, checkout } = await placeOrder({ ...address, line2: address.line2 || undefined }).unwrap();
      // 2. Customer pays; 3. our server verifies the signature.
      let result: 'paid' | 'dismissed';
      try {
        result = await pay(order.id, checkout);
      } catch (err) {
        navigate(`/orders/${order.id}`, { state: { payError: errorMessage(err, err instanceof Error ? err.message : 'Payment failed') } });
        return;
      }
      navigate(`/orders/${order.id}`, { state: { justPaid: result === 'paid' } });
    } catch (err) {
      setError(errorMessage(err, 'Could not place the order'));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <section className="card space-y-4 p-5">
        <h1 className="text-2xl font-bold">Delivery address</h1>
        <div className="grid gap-4 sm:grid-cols-2">
          {FIELDS.map((f) => (
            <div key={f.name} className={f.name.startsWith('line') ? 'sm:col-span-2' : ''}>
              <label htmlFor={f.name} className="label">
                {f.label}
              </label>
              <input
                id={f.name}
                name={f.name}
                className="input"
                autoComplete={f.autoComplete}
                inputMode={f.inputMode}
                required={!f.optional}
                pattern={f.pattern}
                title={f.hint}
                value={address[f.name] ?? ''}
                onChange={(e) => setAddress((a) => ({ ...a, [f.name]: e.target.value }))}
              />
            </div>
          ))}
        </div>
      </section>
      <aside className="card h-fit space-y-3 p-5" aria-label="Order summary">
        <h2 className="text-lg font-bold">Order summary</h2>
        <ul className="space-y-2 text-sm">
          {cart.lines.map((l) => (
            <li key={l.product.id} className="flex justify-between gap-2">
              <span className="truncate">
                {l.product.name} × {l.quantity}
              </span>
              <span>{formatPrice(l.product.price * l.quantity)}</span>
            </li>
          ))}
        </ul>
        <div className="flex justify-between border-t border-slate-200 pt-2 text-sm dark:border-slate-800">
          <span>Delivery</span>
          <span>{cart.shippingFee ? formatPrice(cart.shippingFee) : 'Free'}</span>
        </div>
        <div className="flex justify-between text-lg font-bold">
          <span>Total</span>
          <span>{formatPrice(cart.total)}</span>
        </div>
        {error && (
          <p role="alert" className="text-sm text-rose-600">
            {error}
          </p>
        )}
        <button className="btn-primary w-full py-3" disabled={busy || placing.isLoading || !cart.canCheckout}>
          {busy ? 'Processing…' : `Pay ${formatPrice(cart.total)}`}
        </button>
        <p className="text-center text-xs text-slate-500">Test mode: no real money is charged.</p>
      </aside>
      {dialog}
    </form>
  );
}
