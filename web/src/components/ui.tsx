import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { discountPercent, formatPrice } from '../lib/format';
import type { Product } from '../types';

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <div role="status" className="flex justify-center py-16">
      <span className="h-8 w-8 animate-spin rounded-full border-4 border-brand-600/20 border-t-brand-600" />
      <span className="sr-only">{label}</span>
    </div>
  );
}

export function ErrorBox({ children, onRetry }: { children: ReactNode; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
      {children}
      {onRetry && (
        <button className="ml-3 font-semibold underline" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

export function Empty({ emoji, title, children }: { emoji: string; title: string; children?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center gap-3 px-6 py-16 text-center">
      <span className="text-5xl" aria-hidden>
        {emoji}
      </span>
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </div>
  );
}

export function Stars({ value, count, size = 'sm' }: { value: number; count?: number; size?: 'sm' | 'lg' }) {
  const rounded = Math.round(value * 2) / 2;
  return (
    <span className={`inline-flex items-center gap-1 ${size === 'lg' ? 'text-base' : 'text-xs'}`} aria-label={`Rated ${value} out of 5${count !== undefined ? ` from ${count} reviews` : ''}`}>
      <span className="text-amber-500" aria-hidden>
        {'★'.repeat(Math.floor(rounded))}
        {rounded % 1 ? '⯪' : ''}
        <span className="text-slate-300 dark:text-slate-600">{'★'.repeat(5 - Math.ceil(rounded))}</span>
      </span>
      {count !== undefined && <span className="text-slate-500">({count})</span>}
    </span>
  );
}

export function Price({ price, mrp, large }: { price: number; mrp: number | null; large?: boolean }) {
  const off = discountPercent(price, mrp);
  return (
    <span className="flex flex-wrap items-baseline gap-2">
      <span className={large ? 'text-3xl font-bold' : 'text-lg font-bold'}>{formatPrice(price)}</span>
      {off && (
        <>
          <span className="text-sm text-slate-500 line-through">{formatPrice(mrp!)}</span>
          <span className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">{off}% off</span>
        </>
      )}
    </span>
  );
}

/** Product photo with a soft fallback if the image fails to load. */
export function ProductImage({ product, className = '' }: { product: Pick<Product, 'name' | 'images'>; className?: string }) {
  const [failed, setFailed] = useState(false);
  const src = product.images[0]?.url;
  if (!src || failed) {
    return (
      <div className={`flex items-center justify-center bg-slate-100 text-4xl dark:bg-slate-800 ${className}`} aria-label={product.name}>
        🛍️
      </div>
    );
  }
  return <img src={src} alt={product.name} loading="lazy" onError={() => setFailed(true)} className={`object-cover ${className}`} />;
}

export function StockBadge({ stock }: { stock: number }) {
  if (stock === 0) return <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-700 dark:text-slate-200">Out of stock</span>;
  if (stock <= 5) return <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-900/50 dark:text-amber-200">Only {stock} left</span>;
  return null;
}

export function ProductCard({ product }: { product: Product }) {
  return (
    <Link to={`/products/${product.slug}`} className="card group flex flex-col overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lg">
      <div className="relative aspect-square overflow-hidden">
        <ProductImage product={product} className="h-full w-full transition group-hover:scale-105" />
        <span className="absolute left-2 top-2">
          <StockBadge stock={product.stock} />
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-1 p-4">
        <span className="text-xs font-medium uppercase tracking-wide text-slate-500">{product.brand}</span>
        <h3 className="line-clamp-2 font-medium leading-snug">{product.name}</h3>
        {product.ratingCount > 0 && <Stars value={product.ratingAvg} count={product.ratingCount} />}
        <div className="mt-auto pt-2">
          <Price price={product.price} mrp={product.mrp} />
        </div>
      </div>
    </Link>
  );
}

export function ProductGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4" aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="card animate-pulse overflow-hidden">
          <div className="aspect-square bg-slate-200 dark:bg-slate-800" />
          <div className="space-y-2 p-4">
            <div className="h-3 w-1/3 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-4 w-3/4 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-5 w-1/4 rounded bg-slate-200 dark:bg-slate-800" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function Pagination({ page, pages, onPage }: { page: number; pages: number; onPage: (p: number) => void }) {
  if (pages <= 1) return null;
  return (
    <nav aria-label="Pagination" className="flex items-center justify-center gap-2 pt-6">
      <button className="btn-secondary" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        ← Previous
      </button>
      <span className="px-2 text-sm text-slate-600 dark:text-slate-400">
        Page {page} of {pages}
      </span>
      <button className="btn-secondary" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        Next →
      </button>
    </nav>
  );
}

export function QuantityStepper({ value, max, onChange, disabled, label }: { value: number; max: number; onChange: (n: number) => void; disabled?: boolean; label: string }) {
  return (
    <div className="inline-flex items-center rounded-lg border border-slate-300 dark:border-slate-700" role="group" aria-label={label}>
      <button className="px-3 py-1.5 text-lg disabled:opacity-40" onClick={() => onChange(value - 1)} disabled={disabled || value <= 1} aria-label="Decrease quantity">
        −
      </button>
      <span className="min-w-8 text-center text-sm font-semibold" aria-live="polite">
        {value}
      </span>
      <button className="px-3 py-1.5 text-lg disabled:opacity-40" onClick={() => onChange(value + 1)} disabled={disabled || value >= max} aria-label="Increase quantity">
        +
      </button>
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    pending: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200',
    paid: 'bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-200',
    shipped: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/50 dark:text-indigo-200',
    delivered: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200',
    cancelled: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200',
  };
  const label: Record<string, string> = { pending: 'Awaiting payment', paid: 'Paid', shipped: 'Shipped', delivered: 'Delivered', cancelled: 'Cancelled' };
  return <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${styles[status] ?? ''}`}>{label[status] ?? status}</span>;
}
