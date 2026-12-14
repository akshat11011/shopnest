import { useSearchParams } from 'react-router';
import type { ProductQuery } from '../store/api';

/**
 * All filters live in the URL (?category=home&brand=Hearth&sort=price_asc&page=2), so a filtered
 * page can be bookmarked or shared, and the back button undoes a filter.
 */
export function useCatalogParams() {
  const [params, setParams] = useSearchParams();
  const query: ProductQuery = {
    q: params.get('q') || undefined,
    category: params.get('category') || undefined,
    brand: params.get('brand') || undefined,
    minPrice: params.get('minPrice') ? Number(params.get('minPrice')) : undefined,
    maxPrice: params.get('maxPrice') ? Number(params.get('maxPrice')) : undefined,
    inStock: params.get('inStock') === 'true' ? 'true' : undefined,
    sort: params.get('sort') || undefined,
    page: Number(params.get('page')) || 1,
    limit: 12,
  };
  /** Change some filters; any change except paging goes back to page 1. */
  const update = (changes: Record<string, string | undefined>) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      for (const [k, v] of Object.entries(changes)) {
        if (v) next.set(k, v);
        else next.delete(k);
      }
      if (!('page' in changes)) next.delete('page');
      if ('category' in changes) next.delete('brand'); // brands differ per category
      return next;
    });
  };
  return { query, params, update };
}
