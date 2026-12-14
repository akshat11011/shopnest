import { useState } from 'react';
import { Link } from 'react-router';
import { useAdminProductsQuery, useHideProductMutation, useMeQuery, useSaveProductMutation } from '../../store/api';
import { errorMessage, formatPrice } from '../../lib/format';
import { ErrorBox, Pagination, ProductImage, Spinner } from '../../components/ui';
import type { Product } from '../../types';

function Row({ product, readOnly, onError }: { product: Product; readOnly: boolean; onError: (m: string) => void }) {
  const [hide, hiding] = useHideProductMutation();
  const [save, saving] = useSaveProductMutation();
  const toggle = () =>
    (product.isActive ? hide(product.id) : save({ id: product.id, body: { isActive: true } }))
      .unwrap()
      .catch((err: unknown) => onError(errorMessage(err)));
  return (
    <tr className={`border-t border-slate-100 dark:border-slate-800 ${product.isActive ? '' : 'opacity-50'}`}>
      <td className="py-2 pr-3">
        <div className="flex items-center gap-3">
          <ProductImage product={product} className="h-10 w-10 shrink-0 rounded-lg" />
          <div className="min-w-0">
            <p className="truncate font-medium">{product.name}</p>
            <p className="text-xs text-slate-500">
              {product.brand} · {product.category}
              {!product.isActive && ' · hidden'}
            </p>
          </div>
        </div>
      </td>
      <td className="py-2 pr-3 text-right tabular-nums">{formatPrice(product.price)}</td>
      <td className={`py-2 pr-3 text-right tabular-nums font-semibold ${product.stock === 0 ? 'text-rose-600' : product.stock <= 5 ? 'text-amber-600' : ''}`}>{product.stock}</td>
      <td className="py-2 text-right">
        <div className="flex justify-end gap-2">
          <Link to={`/admin/products/${product.id}`} className="btn-secondary px-3 py-1">
            Edit
          </Link>
          <button className="btn-secondary px-3 py-1" onClick={toggle} disabled={readOnly || hiding.isLoading || saving.isLoading}>
            {product.isActive ? 'Hide' : 'Show'}
          </button>
        </div>
      </td>
    </tr>
  );
}

export function AdminProductsPage() {
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const { data: user } = useMeQuery();
  const { data, isLoading, isError, refetch } = useAdminProductsQuery({ q: q.trim() || undefined, page, limit: 20 });
  const [error, setError] = useState('');
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="admin-search" className="sr-only">
          Search products
        </label>
        <input
          id="admin-search"
          className="input max-w-xs"
          placeholder="Search products"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
        />
        <Link to="/admin/products/new" className="btn-primary ml-auto">
          + New product
        </Link>
      </div>
      {error && <ErrorBox>{error}</ErrorBox>}
      {isLoading ? (
        <Spinner />
      ) : isError ? (
        <ErrorBox onRetry={refetch}>Could not load products.</ErrorBox>
      ) : (
        <div className="card overflow-x-auto p-4">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="text-left text-slate-500">
              <tr>
                <th className="pb-2">Product</th>
                <th className="pb-2 pr-3 text-right">Price</th>
                <th className="pb-2 pr-3 text-right">Stock</th>
                <th className="pb-2 text-right">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data?.items.map((p) => (
                <Row key={p.id} product={p} readOnly={Boolean(user?.readOnly)} onError={setError} />
              ))}
            </tbody>
          </table>
          {data && <Pagination page={data.page} pages={data.pages} onPage={setPage} />}
        </div>
      )}
    </div>
  );
}
