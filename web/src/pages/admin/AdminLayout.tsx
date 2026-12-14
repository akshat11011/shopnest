import { Suspense } from 'react';
import { NavLink, Outlet } from 'react-router';
import { Spinner } from '../../components/ui';
import { useMeQuery } from '../../store/api';

const LINKS = [
  { to: '/admin', label: '📊 Dashboard', end: true },
  { to: '/admin/products', label: '📦 Products' },
  { to: '/admin/orders', label: '🧾 Orders' },
];

export function AdminLayout() {
  const { data: user } = useMeQuery();
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Admin</h1>
        <nav aria-label="Admin sections" className="flex gap-1 rounded-xl bg-slate-200/60 p-1 dark:bg-slate-800/60">
          {LINKS.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} className={({ isActive }) => `rounded-lg px-3 py-1.5 text-sm font-medium ${isActive ? 'bg-white shadow dark:bg-slate-900' : 'text-slate-600 dark:text-slate-400'}`}>
              {l.label}
            </NavLink>
          ))}
        </nav>
      </div>
      {user?.readOnly && (
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
          👀 You're using the read-only demo admin: you can look at everything, but changes are blocked by the server.
        </p>
      )}
      <Suspense fallback={<Spinner />}>
        <Outlet />
      </Suspense>
    </div>
  );
}
