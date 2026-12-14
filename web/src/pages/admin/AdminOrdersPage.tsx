import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { useAdminOrdersQuery, useMeQuery, useSetOrderStatusMutation } from '../../store/api';
import { errorMessage, formatDate, formatPrice, STATUS_LABEL } from '../../lib/format';
import type { AdminOrder, OrderStatus } from '../../types';
import { ErrorBox, Pagination, Spinner, StatusBadge } from '../../components/ui';

/** The next step(s) an admin can take, mirroring the server's rules. */
const ACTIONS: Record<OrderStatus, { to: OrderStatus; label: string }[]> = {
  pending: [{ to: 'cancelled', label: 'Cancel' }],
  paid: [
    { to: 'shipped', label: 'Mark shipped' },
    { to: 'cancelled', label: 'Cancel' },
  ],
  shipped: [{ to: 'delivered', label: 'Mark delivered' }],
  delivered: [],
  cancelled: [],
};

function OrderRow({ order, readOnly, onError }: { order: AdminOrder; readOnly: boolean; onError: (m: string) => void }) {
  const [setStatus, state] = useSetOrderStatusMutation();
  const act = (to: OrderStatus) => {
    if (to === 'cancelled' && !window.confirm('Cancel this order and return its stock?')) return;
    setStatus({ id: order.id, status: to })
      .unwrap()
      .catch((err) => onError(errorMessage(err)));
  };
  return (
    <tr className="border-t border-slate-100 align-top dark:border-slate-800">
      <td className="py-3 pr-3">
        <p className="font-mono text-xs">#{order.id.slice(-8).toUpperCase()}</p>
        <p className="text-xs text-slate-500">{formatDate(order.createdAt)}</p>
      </td>
      <td className="py-3 pr-3">
        <p className="font-medium">{order.customer?.name ?? 'Deleted user'}</p>
        <p className="text-xs text-slate-500">{order.customer?.email}</p>
      </td>
      <td className="py-3 pr-3 text-xs text-slate-600 dark:text-slate-400">
        {order.items.map((i) => (
          <p key={i.productId}>
            {i.name} × {i.quantity}
          </p>
        ))}
      </td>
      <td className="py-3 pr-3 text-right font-semibold tabular-nums">{formatPrice(order.total)}</td>
      <td className="py-3 pr-3">
        <StatusBadge status={order.status} />
      </td>
      <td className="py-3 text-right">
        <div className="flex flex-wrap justify-end gap-2">
          {ACTIONS[order.status].map((a) => (
            <button key={a.to} className={a.to === 'cancelled' ? 'btn-secondary px-3 py-1' : 'btn-primary px-3 py-1'} disabled={readOnly || state.isLoading} onClick={() => act(a.to)}>
              {a.label}
            </button>
          ))}
        </div>
      </td>
    </tr>
  );
}

export function AdminOrdersPage() {
  const [params, setParams] = useSearchParams();
  const status = (params.get('status') as OrderStatus | null) ?? undefined;
  const page = Number(params.get('page')) || 1;
  const { data: user } = useMeQuery();
  const { data, isLoading, isError, refetch } = useAdminOrdersQuery({ status, page });
  const [error, setError] = useState('');

  const go = (next: { status?: string; page?: number }) => {
    const p = new URLSearchParams();
    const s = 'status' in next ? next.status : status;
    if (s) p.set('status', s);
    if (next.page && next.page > 1) p.set('page', String(next.page));
    setParams(p);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1" role="group" aria-label="Filter by status">
        {[undefined, ...(Object.keys(STATUS_LABEL) as OrderStatus[])].map((s) => (
          <button key={s ?? 'all'} onClick={() => go({ status: s })} aria-pressed={status === s} className={`rounded-full px-3 py-1 text-sm ${status === s ? 'bg-brand-600 text-white' : 'bg-white hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800'}`}>
            {s ? STATUS_LABEL[s] : 'All'}
          </button>
        ))}
      </div>
      {error && <ErrorBox>{error}</ErrorBox>}
      {isLoading ? (
        <Spinner />
      ) : isError ? (
        <ErrorBox onRetry={refetch}>Could not load orders.</ErrorBox>
      ) : data?.items.length === 0 ? (
        <p className="card p-8 text-center text-slate-500">No orders here.</p>
      ) : (
        <div className="card overflow-x-auto p-4">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="text-left text-slate-500">
              <tr>
                <th className="pb-2">Order</th>
                <th className="pb-2">Customer</th>
                <th className="pb-2">Items</th>
                <th className="pb-2 pr-3 text-right">Total</th>
                <th className="pb-2">Status</th>
                <th className="pb-2 text-right">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data?.items.map((o) => (
                <OrderRow key={o.id} order={o} readOnly={Boolean(user?.readOnly)} onError={setError} />
              ))}
            </tbody>
          </table>
          {data && <Pagination page={data.page} pages={data.pages} onPage={(p) => go({ page: p })} />}
        </div>
      )}
    </div>
  );
}
