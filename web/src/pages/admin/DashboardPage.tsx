import { useState } from 'react';
import { Link } from 'react-router';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useStatsQuery } from '../../store/api';
import { useTheme } from '../../hooks/useTheme';
import { formatPrice, STATUS_LABEL } from '../../lib/format';
import type { OrderStatus, Stats } from '../../types';
import { ErrorBox, Spinner, StatusBadge } from '../../components/ui';

// One series, one hue. Both steps were checked for lightness, chroma and contrast on their surface.
const SERIES = { light: '#0d9488', dark: '#11a597' };

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="card p-5">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums">{value}</p>
      {hint && <p className="text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

const shortDate = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const compactRupees = (paise: number) => `₹${new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 }).format(paise / 100)}`;

function RevenueChart({ data }: { data: Stats['byDay'] }) {
  const { dark } = useTheme();
  const [table, setTable] = useState(false);
  const ink = dark ? '#94a3b8' : '#64748b';
  return (
    <section className="card p-5" aria-labelledby="rev-title">
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 id="rev-title" className="font-semibold">
          Revenue per day
        </h2>
        <button className="text-sm font-medium text-brand-600 hover:underline" onClick={() => setTable((t) => !t)} aria-pressed={table}>
          {table ? 'Show chart' : 'Show table'}
        </button>
      </div>
      {table ? (
        <div className="max-h-72 overflow-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-slate-500">
              <tr>
                <th className="py-1">Date</th>
                <th className="py-1 text-right">Orders</th>
                <th className="py-1 text-right">Revenue</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {data.map((d) => (
                <tr key={d.date} className="border-t border-slate-100 dark:border-slate-800">
                  <td className="py-1">{shortDate(d.date)}</td>
                  <td className="py-1 text-right">{d.orders}</td>
                  <td className="py-1 text-right">{formatPrice(d.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="h-72" role="img" aria-label={`Bar chart of revenue per day for the last ${data.length} days`}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 4, right: 4, left: 4, bottom: 0 }} barCategoryGap={2}>
              <CartesianGrid vertical={false} stroke={dark ? '#1e293b' : '#e2e8f0'} />
              <XAxis dataKey="date" tickFormatter={shortDate} tick={{ fill: ink, fontSize: 12 }} axisLine={false} tickLine={false} minTickGap={24} />
              <YAxis tickFormatter={compactRupees} tick={{ fill: ink, fontSize: 12 }} axisLine={false} tickLine={false} width={56} />
              <Tooltip
                cursor={{ fill: dark ? '#ffffff10' : '#0f172a0d' }}
                contentStyle={{ background: dark ? '#0f172a' : '#fff', border: `1px solid ${dark ? '#334155' : '#e2e8f0'}`, borderRadius: 12, fontSize: 13 }}
                labelFormatter={(d) => shortDate(String(d))}
                formatter={(v, _n, item) => [`${formatPrice(Number(v))} · ${(item.payload as { orders: number }).orders} orders`, 'Revenue']}
              />
              <Bar dataKey="revenue" fill={dark ? SERIES.dark : SERIES.light} radius={[4, 4, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}

export function DashboardPage() {
  const [days, setDays] = useState(30);
  const { data, isLoading, isError, refetch } = useStatsQuery(days);
  if (isLoading) return <Spinner />;
  if (isError || !data) return <ErrorBox onRetry={refetch}>Could not load the dashboard.</ErrorBox>;
  const maxStatus = Math.max(1, ...Object.values(data.byStatus));

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <label htmlFor="range" className="sr-only">
          Time range
        </label>
        <select id="range" className="input w-auto" value={days} onChange={(e) => setDays(Number(e.target.value))}>
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
          <option value={90}>Last 90 days</option>
        </select>
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Tile label="Revenue" value={formatPrice(data.revenue)} hint={`Paid orders, last ${data.days} days`} />
        <Tile label="Paid orders" value={String(data.orders)} />
        <Tile label="Average order" value={formatPrice(Math.round(data.avgOrderValue / 100) * 100)} />
        <Tile label="Customers" value={String(data.customers)} hint="All time" />
      </div>
      <RevenueChart data={data.byDay} />
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="card p-5" aria-labelledby="status-title">
          <h2 id="status-title" className="mb-3 font-semibold">
            Orders by status <span className="text-xs font-normal text-slate-500">(all time)</span>
          </h2>
          <ul className="space-y-2">
            {(Object.keys(STATUS_LABEL) as OrderStatus[]).map((s) => (
              <li key={s}>
                <Link to={`/admin/orders?status=${s}`} className="grid grid-cols-[140px_1fr_40px] items-center gap-2 text-sm hover:opacity-80">
                  <StatusBadge status={s} />
                  <span className="h-2 rounded-full bg-slate-100 dark:bg-slate-800">
                    <span className="block h-2 rounded-full bg-slate-400 dark:bg-slate-500" style={{ width: `${(data.byStatus[s] / maxStatus) * 100}%` }} />
                  </span>
                  <span className="text-right font-semibold tabular-nums">{data.byStatus[s]}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <section className="card p-5" aria-labelledby="top-title">
          <h2 id="top-title" className="mb-3 font-semibold">
            Top products
          </h2>
          {data.topProducts.length === 0 ? (
            <p className="text-sm text-slate-500">No sales in this period.</p>
          ) : (
            <ol className="space-y-2 text-sm">
              {data.topProducts.map((p, i) => (
                <li key={p.productId} className="flex justify-between gap-2">
                  <span className="truncate">
                    <span className="mr-2 text-slate-400">{i + 1}.</span>
                    {p.name}
                  </span>
                  <span className="shrink-0 tabular-nums text-slate-600 dark:text-slate-400">
                    {p.units} sold · <span className="font-semibold text-slate-900 dark:text-slate-100">{formatPrice(p.revenue)}</span>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
        <section className="card p-5" aria-labelledby="stock-title">
          <h2 id="stock-title" className="mb-3 font-semibold">
            ⚠️ Low stock
          </h2>
          {data.lowStock.length === 0 ? (
            <p className="text-sm text-slate-500">Everything is well stocked.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {data.lowStock.map((p) => (
                <li key={p.id} className="flex justify-between gap-2">
                  <Link to={`/admin/products/${p.id}`} className="truncate hover:underline">
                    {p.name}
                  </Link>
                  <span className={`shrink-0 font-semibold ${p.stock === 0 ? 'text-rose-600' : 'text-amber-600'}`}>{p.stock === 0 ? 'Out of stock' : `${p.stock} left`}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
