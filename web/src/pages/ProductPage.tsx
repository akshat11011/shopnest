import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useDeleteReviewMutation, useMeQuery, useProductQuery, useReviewsQuery, useSaveReviewMutation } from '../store/api';
import { useCart } from '../hooks/useCart';
import { MAX_QTY } from '../store/guestCart';
import { CATEGORIES, type Product } from '../types';
import { errorMessage, formatDate } from '../lib/format';
import { Empty, ErrorBox, Pagination, Price, ProductImage, QuantityStepper, Spinner, Stars, StockBadge } from '../components/ui';

function AddToCart({ product }: { product: Product }) {
  const cart = useCart();
  const navigate = useNavigate();
  const inCart = cart.quantityOf(product.id);
  const [qty, setQty] = useState(1);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const max = Math.max(1, Math.min(MAX_QTY, product.stock) - inCart);

  if (product.stock === 0) {
    return <p className="rounded-lg bg-slate-100 p-3 text-sm font-medium dark:bg-slate-800">Out of stock. Check back soon.</p>;
  }
  const add = async () => {
    setMessage(null);
    try {
      await cart.setQuantity(product, inCart + qty);
      setMessage({ ok: true, text: `Added ${qty} to your cart` });
      setQty(1);
    } catch (err) {
      setMessage({ ok: false, text: errorMessage(err, 'Could not add to cart') });
    }
  };
  const full = inCart >= Math.min(MAX_QTY, product.stock);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <QuantityStepper label="Quantity" value={qty} max={max} onChange={setQty} disabled={full} />
        <button className="btn-primary px-6" onClick={add} disabled={cart.updating || full}>
          {full ? 'Max in cart' : 'Add to cart'}
        </button>
        {inCart > 0 && (
          <button className="btn-secondary" onClick={() => navigate('/cart')}>
            Go to cart ({inCart})
          </button>
        )}
      </div>
      {message && (
        <p role="status" className={`text-sm ${message.ok ? 'text-emerald-600' : 'text-rose-600'}`}>
          {message.text}
        </p>
      )}
    </div>
  );
}

function ReviewForm({ productId, existing, onSaved }: { productId: string; existing?: { rating: number; comment: string }; onSaved: (msg: string) => void }) {
  const [rating, setRating] = useState(existing?.rating ?? 5);
  const [comment, setComment] = useState(existing?.comment ?? '');
  const [save, state] = useSaveReviewMutation();
  const [remove] = useDeleteReviewMutation();
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    onSaved('');
    // The form remounts in "edit" mode after the first save, so the parent shows the message.
    await save({ productId, rating, comment })
      .unwrap()
      .then(() => onSaved('Thanks! Your review is saved.'))
      .catch(() => {});
  };
  return (
    <form onSubmit={submit} className="card space-y-3 p-4">
      <h3 className="font-semibold">{existing ? 'Edit your review' : 'Write a review'}</h3>
      <fieldset>
        <legend className="label">Rating</legend>
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" onClick={() => setRating(n)} aria-label={`${n} star${n > 1 ? 's' : ''}`} aria-pressed={rating === n} className={`text-2xl ${n <= rating ? 'text-amber-500' : 'text-slate-300 dark:text-slate-600'}`}>
              ★
            </button>
          ))}
        </div>
      </fieldset>
      <div>
        <label htmlFor="review" className="label">
          Your review
        </label>
        <textarea id="review" className="input min-h-24" value={comment} onChange={(e) => setComment(e.target.value)} required minLength={3} maxLength={1000} />
      </div>
      {state.isError && <p className="text-sm text-rose-600">{errorMessage(state.error)}</p>}
      <div className="flex gap-2">
        <button className="btn-primary" disabled={state.isLoading}>
          {state.isLoading ? 'Saving…' : 'Save review'}
        </button>
        {existing && (
          <button type="button" className="btn-secondary" onClick={() => remove(productId).unwrap().then(() => onSaved('Review deleted.'))}>
            Delete
          </button>
        )}
      </div>
    </form>
  );
}

function Reviews({ product }: { product: Product }) {
  const [page, setPage] = useState(1);
  const { data } = useReviewsQuery({ productId: product.id, page });
  const { data: user } = useMeQuery();
  const mine = data?.items.find((r) => r.userId === user?.id);
  const [saved, setSaved] = useState('');

  return (
    <section className="space-y-4" aria-labelledby="reviews-title">
      <div className="flex items-center gap-3">
        <h2 id="reviews-title" className="text-xl font-bold">
          Reviews
        </h2>
        {product.ratingCount > 0 && <Stars value={product.ratingAvg} count={product.ratingCount} size="lg" />}
      </div>
      {user ? (
        <>
          <ReviewForm key={mine?.id ?? 'new'} productId={product.id} existing={mine} onSaved={setSaved} />
          {saved && (
            <p role="status" className="text-sm text-emerald-600">
              {saved}
            </p>
          )}
        </>
      ) : (
        <p className="text-sm text-slate-500">
          <Link to={`/login?next=/products/${product.slug}`} className="font-semibold text-brand-600 hover:underline">
            Log in
          </Link>{' '}
          to review a product you bought.
        </p>
      )}
      {data && data.items.length === 0 ? (
        <p className="text-sm text-slate-500">No reviews yet.</p>
      ) : (
        <ul className="space-y-3">
          {data?.items.map((r) => (
            <li key={r.id} className="card p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">{r.userName}</span>
                <span className="text-xs text-slate-500">{formatDate(r.createdAt)}</span>
              </div>
              <Stars value={r.rating} />
              <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">{r.comment}</p>
            </li>
          ))}
        </ul>
      )}
      {data && <Pagination page={data.page} pages={data.pages} onPage={setPage} />}
    </section>
  );
}

export function ProductPage() {
  const { slug = '' } = useParams();
  const { data: product, isLoading, error, refetch } = useProductQuery(slug);
  const [active, setActive] = useState(0);

  if (isLoading) return <Spinner />;
  if (error && 'status' in error && error.status === 404) {
    return (
      <Empty emoji="🤷" title="Product not found">
        <Link to="/products" className="btn-primary">
          Browse products
        </Link>
      </Empty>
    );
  }
  if (error || !product) return <ErrorBox onRetry={refetch}>Could not load this product.</ErrorBox>;
  const category = CATEGORIES.find((c) => c.value === product.category);
  const image = product.images[active] ?? product.images[0];

  return (
    <div className="space-y-12">
      <nav aria-label="Breadcrumb" className="text-sm text-slate-500">
        <Link to="/products" className="hover:underline">
          Products
        </Link>{' '}
        /{' '}
        <Link to={`/products?category=${product.category}`} className="hover:underline">
          {category?.label}
        </Link>
      </nav>
      <div className="grid gap-8 md:grid-cols-2">
        <div className="space-y-3">
          <div className="card overflow-hidden">
            <ProductImage product={{ name: product.name, images: image ? [image] : [] }} className="aspect-square w-full" />
          </div>
          {product.images.length > 1 && (
            <div className="flex gap-2">
              {product.images.map((img, i) => (
                <button key={img.url} onClick={() => setActive(i)} aria-label={`Show image ${i + 1}`} className={`h-16 w-16 overflow-hidden rounded-lg border-2 ${i === active ? 'border-brand-600' : 'border-transparent'}`}>
                  <img src={img.url} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="space-y-5">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-brand-600">{product.brand}</p>
            <h1 className="mt-1 text-3xl font-bold">{product.name}</h1>
            {product.ratingCount > 0 && (
              <a href="#reviews-title" className="mt-2 inline-block">
                <Stars value={product.ratingAvg} count={product.ratingCount} />
              </a>
            )}
          </div>
          <div className="flex items-center gap-3">
            <Price price={product.price} mrp={product.mrp} large />
            <StockBadge stock={product.stock} />
          </div>
          <p className="text-xs text-slate-500">Inclusive of all taxes. Free delivery over ₹999.</p>
          <AddToCart product={product} />
          <div>
            <h2 className="mb-1 font-semibold">About this item</h2>
            <p className="whitespace-pre-line leading-relaxed text-slate-700 dark:text-slate-300">{product.description}</p>
          </div>
        </div>
      </div>
      <Reviews product={product} />
    </div>
  );
}
