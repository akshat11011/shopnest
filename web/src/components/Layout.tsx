import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, Outlet, ScrollRestoration, useLocation, useNavigate, useSearchParams } from 'react-router';
import { shopApi, useLogoutMutation, useMeQuery, useMergeCartMutation } from '../store/api';
import { guestCart } from '../store/guestCart';
import { useAppDispatch, useAppSelector } from '../store';
import { useCart } from '../hooks/useCart';
import { useTheme } from '../hooks/useTheme';
import { CATEGORIES } from '../types';

/** When a visitor with a guest cart logs in, move that cart into their account once. */
function useMergeGuestCartOnLogin() {
  const { data: user } = useMeQuery();
  const lines = useAppSelector((s) => s.guestCart.lines);
  const [merge] = useMergeCartMutation();
  const dispatch = useAppDispatch();
  const merging = useRef(false);
  useEffect(() => {
    if (!user || lines.length === 0 || merging.current) return;
    merging.current = true;
    merge(lines.map((l) => ({ productId: l.product.id, quantity: l.quantity })))
      .unwrap()
      .then(() => dispatch(guestCart.clear()))
      .catch(() => {}) // keep the guest cart; we'll try again next time
      .finally(() => {
        merging.current = false;
      });
  }, [user, lines, merge, dispatch]);
}

function SearchBox() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [q, setQ] = useState(params.get('q') ?? '');
  const current = params.get('q') ?? '';
  const [lastCurrent, setLastCurrent] = useState(current);
  if (current !== lastCurrent) {
    // The URL changed (e.g. back button): show its search text.
    setLastCurrent(current);
    setQ(current);
  }
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const term = q.trim();
    navigate(term ? `/products?q=${encodeURIComponent(term)}` : '/products');
  };
  return (
    <form role="search" onSubmit={submit} className="relative w-full">
      <label htmlFor="site-search" className="sr-only">
        Search products
      </label>
      <input id="site-search" className="input pl-9" placeholder="Search headphones, kurtas, lamps…" value={q} onChange={(e) => setQ(e.target.value)} />
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden>
        🔍
      </span>
    </form>
  );
}

function AccountMenu() {
  const { data: user, isLoading } = useMeQuery();
  const [logout] = useLogoutMutation();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  if (isLoading) return <span className="h-9 w-20" />;
  if (!user) {
    return (
      <Link to="/login" className="btn-secondary">
        Log in
      </Link>
    );
  }
  const signOut = async () => {
    setOpen(false);
    await logout().catch(() => {});
    dispatch(shopApi.util.resetApiState()); // forget everything cached for this user
    navigate('/');
  };
  return (
    <div className="relative" ref={ref}>
      <button className="btn-secondary" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-600 text-xs text-white" aria-hidden>
          {user.name[0]?.toUpperCase()}
        </span>
        <span className="hidden max-w-28 truncate sm:inline">{user.name.split(' ')[0]}</span>
      </button>
      {open && (
        <div role="menu" className="card absolute right-0 z-30 mt-2 w-52 overflow-hidden py-1 shadow-xl">
          <p className="truncate px-4 py-2 text-xs text-slate-500">{user.email}</p>
          <Link role="menuitem" to="/orders" className="block px-4 py-2 text-sm hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => setOpen(false)}>
            My orders
          </Link>
          {user.role === 'admin' && (
            <Link role="menuitem" to="/admin" className="block px-4 py-2 text-sm hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => setOpen(false)}>
              Admin dashboard
            </Link>
          )}
          <button role="menuitem" className="block w-full px-4 py-2 text-left text-sm text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-800" onClick={signOut}>
            Log out
          </button>
        </div>
      )}
    </div>
  );
}

export function ThemeToggle() {
  const { dark, toggle } = useTheme();
  return (
    <button className="btn-secondary px-3" onClick={toggle} aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}>
      {dark ? '☀️' : '🌙'}
    </button>
  );
}

export function Layout() {
  useMergeGuestCartOnLogin();
  const { count } = useCart();
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const onCatalog = pathname === '/products';
  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:p-2">
        Skip to content
      </a>
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-950/90">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3">
          <Link to="/" className="flex shrink-0 items-center gap-2 text-lg font-extrabold tracking-tight">
            <img src="/favicon.svg" alt="" className="h-8 w-8" />
            <span className="hidden sm:inline">
              Shop<span className="text-brand-600">Nest</span>
            </span>
          </Link>
          <div className="mx-2 hidden flex-1 md:block">
            <SearchBox />
          </div>
          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle />
            <Link to="/cart" className="btn-secondary relative px-3" aria-label={`Cart, ${count} item${count === 1 ? '' : 's'}`}>
              🛒
              {count > 0 && <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-600 px-1 text-xs font-bold text-white">{count}</span>}
            </Link>
            <AccountMenu />
          </div>
        </div>
        <div className="px-4 pb-3 md:hidden">
          <SearchBox />
        </div>
        <nav aria-label="Categories" className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 pb-2 text-sm">
          {[{ value: '', label: 'All products', emoji: '' }, ...CATEGORIES].map((c) => {
            const active = onCatalog && (params.get('category') ?? '') === c.value;
            return (
              <Link
                key={c.value || 'all'}
                to={c.value ? `/products?category=${c.value}` : '/products'}
                aria-current={active ? 'page' : undefined}
                className={`whitespace-nowrap rounded-full px-3 py-1 ${active ? 'bg-brand-600 text-white' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}
              >
                {c.emoji} {c.label}
              </Link>
            );
          })}
        </nav>
      </header>
      <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">
        <Outlet />
      </main>
      <footer className="border-t border-slate-200 py-6 text-center text-sm text-slate-500 dark:border-slate-800">
        ShopNest is a portfolio project. Payments run in test mode: no real money is charged.
      </footer>
      <ScrollRestoration />
    </div>
  );
}
