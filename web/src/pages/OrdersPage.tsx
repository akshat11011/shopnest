import { useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { useCancelOrderMutation, useMyOrdersQuery, useOrderQuery, useRetryCheckoutMutation } from '../store/api';
import { usePayment } from '../hooks/usePayment';
import { errorMessage, formatDate, formatPrice } from '../lib/format';
import type { Order, OrderStatus } from '../types';
import { Empty, ErrorBox, Spinner, StatusBadge } from '../components/ui';

export function OrdersPage() {
  const { data: orders, isLoading, isError, refetch } = useMyOrdersQuery();
  if (isLoading) return <Spinner />;
  if (isError) return <ErrorBox onRetry={refetch}>Could not load your orders.</ErrorBox>;
  if (!orders?.length) {
    return (
      <Empty emoji="📦" title="No orders yet">
        <Link to="/products" className="btn-primary">
          Start shopping
        </Link>
      </Empty>
    );
  }
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">My orders</h1>
      <ul className="space-y-3">
        {orders.map((o) => (
          <li key={o.id}>
            <Link to={`/orders/${o.id}`} className="card flex flex-wrap items-center justify-between gap-3 p-4 transition hover:shadow-md">
              <div>
                <p className="font-semibold">
                  {o.items[0]?.name}
                  {o.items.length > 1 && <span className="text-slate-500"> + {o.items.length - 1} more</span>}
                </p>
                <p className="text-sm text-slate-500">
                  Ordered {formatDate(o.createdAt)} · #{o.id.slice(-8).toUpperCase()}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <StatusBadge status={o.status} />
                <span className="font-bold">{formatPrice(o.total)}</span>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

const STEPS: OrderStatus[] = ['pending', 'paid', 'shipped', 'delivered'];

function Timeline({ order }: { order: Order }) {
  if (order.status === 'cancelled') {
    return <p className="rounded-lg bg-slate-100 p-3 text-sm dark:bg-slate-800">This order was cancelled. Any reserved stock was released{order.paidAt ? ' and a refund would be issued' : ''}.</p>;
  }
  const reached = STEPS.indexOf(order.status);
  const at = (s: OrderStatus) => order.statusHistory.find((h) => h.status === s)?.at;
  const label: Record<string, string> = { pending: 'Ordered', paid: 'Paid', shipped: 'Shipped', delivered: 'Delivered' };
  return (
    <ol className="grid grid-cols-4 gap-2" aria-label="Order progress">
      {STEPS.map((s, i) => (
        <li key={s} className="flex flex-col items-center text-center">
          <span className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold ${i <= reached ? 'bg-brand-600 text-white' : 'bg-slate-200 text-slate-500 dark:bg-slate-800'}`} aria-hidden>
            {i <= reached ? '✓' : i + 1}
          </span>
          <span className={`mt-1 text-xs font-semibold ${i <= reached ? '' : 'text-slate-400'}`}>
            {label[s]}
            <span className="sr-only">{i <= reached ? ' (done)' : ' (not yet)'}</span>
          </span>
          {at(s) && <span className="text-[11px] text-slate-500">{formatDate(at(s)!)}</span>}
        </li>
      ))}
    </ol>
  );
}

export function OrderPage() {
  const { id = '' } = useParams();
  const location = useLocation();
  const flash = location.state as { justPaid?: boolean; payError?: string } | null;
  const { data: order, isLoading, error } = useOrderQuery(id);
  const [retry, retrying] = useRetryCheckoutMutation();
  const [cancel, cancelling] = useCancelOrderMutation();
  const { pay, dialog } = usePayment();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(flash?.payError ? { ok: false, text: flash.payError } : null);

  if (isLoading) return <Spinner />;
  if (error || !order) {
    return (
      <Empty emoji="🤷" title="Order not found">
        <Link to="/orders" className="btn-primary">
          My orders
        </Link>
      </Empty>
    );
  }

  const payNow = async () => {
    setMessage(null);
    try {
      const checkout = await retry(order.id).unwrap();
      const result = await pay(order.id, checkout);
      if (result === 'paid') setMessage({ ok: true, text: 'Payment received. Thank you!' });
    } catch (err) {
      setMessage({ ok: false, text: errorMessage(err, err instanceof Error ? err.message : 'Payment failed') });
    }
  };
  const cancelOrder = async () => {
    if (!window.confirm('Cancel this order?')) return;
    await cancel(order.id)
      .unwrap()
      .then(() => setMessage({ ok: true, text: 'Order cancelled.' }))
      .catch((err) => setMessage({ ok: false, text: errorMessage(err) }));
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {flash?.justPaid && order.status === 'paid' && (
        <div role="status" className="rounded-2xl bg-emerald-50 p-5 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-100">
          <p className="text-lg font-bold">🎉 Order placed and paid!</p>
          <p className="text-sm">We'll let you know when it ships.</p>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Order #{order.id.slice(-8).toUpperCase()}</h1>
          <p className="text-sm text-slate-500">Placed {formatDate(order.createdAt)}</p>
        </div>
        <StatusBadge status={order.status} />
      </div>
      <div className="card p-5">
        <Timeline order={order} />
      </div>
      {message && (
        <p role="status" className={`text-sm font-medium ${message.ok ? 'text-emerald-600' : 'text-rose-600'}`}>
          {message.text}
        </p>
      )}
      {(order.status === 'pending' || order.status === 'paid') && (
        <div className="flex flex-wrap gap-3">
          {order.status === 'pending' && (
            <button className="btn-primary" onClick={payNow} disabled={retrying.isLoading}>
              Pay {formatPrice(order.total)}
            </button>
          )}
          <button className="btn-secondary" onClick={cancelOrder} disabled={cancelling.isLoading}>
            Cancel order
          </button>
        </div>
      )}
      {order.status === 'pending' && <p className="text-xs text-slate-500">Unpaid orders are cancelled automatically after 30 minutes so the stock goes back on sale.</p>}
      <section className="card divide-y divide-slate-200 dark:divide-slate-800">
        {order.items.map((i) => (
          <div key={i.productId} className="flex items-center gap-4 p-4">
            {i.image && <img src={i.image} alt="" className="h-16 w-16 rounded-lg object-cover" />}
            <div className="flex-1">
              <p className="font-medium">{i.name}</p>
              <p className="text-sm text-slate-500">
                {formatPrice(i.price)} × {i.quantity}
              </p>
            </div>
            <span className="font-semibold">{formatPrice(i.price * i.quantity)}</span>
          </div>
        ))}
        <div className="space-y-1 p-4 text-sm">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span>{formatPrice(order.subtotal)}</span>
          </div>
          <div className="flex justify-between">
            <span>Delivery</span>
            <span>{order.shippingFee ? formatPrice(order.shippingFee) : 'Free'}</span>
          </div>
          <div className="flex justify-between text-base font-bold">
            <span>Total</span>
            <span>{formatPrice(order.total)}</span>
          </div>
        </div>
      </section>
      <section className="card p-4 text-sm">
        <h2 className="mb-1 font-semibold">Delivering to</h2>
        <p>{order.shippingAddress.fullName}</p>
        <p className="text-slate-600 dark:text-slate-400">
          {[order.shippingAddress.line1, order.shippingAddress.line2, order.shippingAddress.city, order.shippingAddress.state, order.shippingAddress.pincode].filter(Boolean).join(', ')}
        </p>
        <p className="text-slate-600 dark:text-slate-400">📞 {order.shippingAddress.phone}</p>
      </section>
      {dialog}
    </div>
  );
}
