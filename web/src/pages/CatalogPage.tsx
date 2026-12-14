import { useState } from 'react';
import { useFacetsQuery, useProductsQuery } from '../store/api';
import { useCatalogParams } from '../hooks/useCatalogParams';
import { CATEGORIES, type Category } from '../types';
import { formatPrice } from '../lib/format';
import { Empty, ErrorBox, Pagination, ProductCard, ProductGridSkeleton } from '../components/ui';

const SORTS = [
  { value: '', label: 'Relevance / newest' },
  { value: 'newest', label: 'Newest first' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
  { value: 'rating', label: 'Top rated' },
];

const PRICE_BANDS = [
  { label: 'Under ₹1,000', max: 100_000 },
  { label: '₹1,000 – ₹2,500', min: 100_000, max: 250_000 },
  { label: '₹2,500 and above', min: 250_000 },
];

function Filters({ query, update }: ReturnType<typeof useCatalogParams>) {
  const { data: facets } = useFacetsQuery(query.category);
  const brands = query.brand?.split(',') ?? [];
  const toggleBrand = (b: string) => {
    const next = brands.includes(b) ? brands.filter((x) => x !== b) : [...brands, b];
    update({ brand: next.join(',') || undefined });
  };
  const band = PRICE_BANDS.findIndex((p) => p.min === query.minPrice && p.max === query.maxPrice);

  return (
    <div className="space-y-6 text-sm">
      <fieldset>
        <legend className="mb-2 font-semibold">Category</legend>
        <div className="space-y-1">
          {[{ value: '', label: 'All' }, ...CATEGORIES].map((c) => (
            <label key={c.value} className="flex cursor-pointer items-center gap-2">
              <input type="radio" name="category" checked={(query.category ?? '') === c.value} onChange={() => update({ category: c.value || undefined })} className="accent-brand-600" />
              {c.label}
            </label>
          ))}
        </div>
      </fieldset>
      {facets && facets.brands.length > 0 && (
        <fieldset>
          <legend className="mb-2 font-semibold">Brand</legend>
          <div className="space-y-1">
            {facets.brands.map((b) => (
              <label key={b.name} className="flex cursor-pointer items-center gap-2">
                <input type="checkbox" checked={brands.includes(b.name)} onChange={() => toggleBrand(b.name)} className="accent-brand-600" />
                {b.name} <span className="text-slate-400">({b.count})</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <fieldset>
        <legend className="mb-2 font-semibold">Price</legend>
        <div className="space-y-1">
          <label className="flex cursor-pointer items-center gap-2">
            <input type="radio" name="price" checked={band === -1 && query.minPrice === undefined && query.maxPrice === undefined} onChange={() => update({ minPrice: undefined, maxPrice: undefined })} className="accent-brand-600" />
            Any price
          </label>
          {PRICE_BANDS.map((p, i) => (
            <label key={p.label} className="flex cursor-pointer items-center gap-2">
              <input type="radio" name="price" checked={band === i} onChange={() => update({ minPrice: p.min?.toString(), maxPrice: p.max?.toString() })} className="accent-brand-600" />
              {p.label}
            </label>
          ))}
        </div>
        {facets && facets.price.max > 0 && (
          <p className="mt-2 text-xs text-slate-500">
            Prices here: {formatPrice(facets.price.min)} – {formatPrice(facets.price.max)}
          </p>
        )}
      </fieldset>
      <label className="flex cursor-pointer items-center gap-2 font-medium">
        <input type="checkbox" checked={query.inStock === 'true'} onChange={(e) => update({ inStock: e.target.checked ? 'true' : undefined })} className="accent-brand-600" />
        In stock only
      </label>
    </div>
  );
}

export function CatalogPage() {
  const catalog = useCatalogParams();
  const { query, update } = catalog;
  const { data, isFetching, isLoading, isError, refetch } = useProductsQuery(query);
  const [showFilters, setShowFilters] = useState(false);
  const categoryLabel = CATEGORIES.find((c) => c.value === (query.category as Category))?.label;
  const activeFilters = [query.brand, query.minPrice, query.maxPrice, query.inStock].filter((v) => v !== undefined).length;

  const title = query.q ? `Results for “${query.q}”` : (categoryLabel ?? 'All products');

  return (
    <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
      <aside className={`${showFilters ? 'block' : 'hidden'} card h-fit p-5 lg:block`} aria-label="Filters">
        <Filters {...catalog} />
      </aside>
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">{title}</h1>
            {data && (
              <p className="text-sm text-slate-500" aria-live="polite">
                {data.total} product{data.total === 1 ? '' : 's'}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button className="btn-secondary lg:hidden" onClick={() => setShowFilters((s) => !s)} aria-expanded={showFilters}>
              Filters{activeFilters ? ` (${activeFilters})` : ''}
            </button>
            <label htmlFor="sort" className="sr-only">
              Sort by
            </label>
            <select id="sort" className="input w-auto" value={query.sort ?? ''} onChange={(e) => update({ sort: e.target.value || undefined })}>
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {isLoading ? (
          <ProductGridSkeleton />
        ) : isError ? (
          <ErrorBox onRetry={refetch}>Could not load products.</ErrorBox>
        ) : data && data.items.length === 0 ? (
          <Empty emoji="🔎" title="No products match">
            <p className="text-sm text-slate-500">Try a different search or remove some filters.</p>
            <button className="btn-secondary" onClick={() => update({ q: undefined, brand: undefined, minPrice: undefined, maxPrice: undefined, inStock: undefined })}>
              Clear filters
            </button>
          </Empty>
        ) : (
          <div className={`grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4 ${isFetching ? 'opacity-60 transition' : ''}`}>
            {data?.items.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        )}
        {data && (
          <Pagination
            page={data.page}
            pages={data.pages}
            onPage={(p) => {
              update({ page: String(p) });
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}
      </section>
    </div>
  );
}
