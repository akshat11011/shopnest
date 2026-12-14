import { Link } from 'react-router';
import { useProductsQuery } from '../store/api';
import { CATEGORIES } from '../types';
import { ErrorBox, ProductCard, ProductGridSkeleton } from '../components/ui';

function Shelf({ title, sort, link }: { title: string; sort: string; link: string }) {
  const { data, isLoading, isError, refetch } = useProductsQuery({ sort, limit: 4 });
  return (
    <section className="space-y-4">
      <div className="flex items-end justify-between">
        <h2 className="text-xl font-bold">{title}</h2>
        <Link to={link} className="text-sm font-semibold text-brand-600 hover:underline">
          See all →
        </Link>
      </div>
      {isLoading ? (
        <ProductGridSkeleton count={4} />
      ) : isError ? (
        <ErrorBox onRetry={refetch}>Could not load products.</ErrorBox>
      ) : (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {data?.items.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}
    </section>
  );
}

export function HomePage() {
  return (
    <div className="space-y-12">
      <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-brand-600 to-emerald-500 px-6 py-12 text-white sm:px-12 sm:py-16">
        <p className="text-sm font-semibold uppercase tracking-widest text-white/80">Winter sale · up to 40% off</p>
        <h1 className="mt-2 max-w-xl text-4xl font-extrabold leading-tight sm:text-5xl">Everyday things, better prices.</h1>
        <p className="mt-4 max-w-lg text-white/90">Electronics, fashion and home essentials. Free delivery on orders over ₹999.</p>
        <Link to="/products" className="btn mt-8 bg-white px-6 py-3 text-brand-700 hover:bg-brand-50">
          Start shopping
        </Link>
      </section>

      <section aria-label="Shop by category" className="grid gap-4 sm:grid-cols-3">
        {CATEGORIES.map((c) => (
          <Link key={c.value} to={`/products?category=${c.value}`} className="card flex items-center gap-4 p-5 transition hover:shadow-lg">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-3xl dark:bg-slate-800" aria-hidden>
              {c.emoji}
            </span>
            <span>
              <span className="block font-semibold">{c.label}</span>
              <span className="text-sm text-slate-500">Shop now →</span>
            </span>
          </Link>
        ))}
      </section>

      <Shelf title="New arrivals" sort="newest" link="/products?sort=newest" />
      <Shelf title="Top rated" sort="rating" link="/products?sort=rating" />
    </div>
  );
}
