import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useAdminProductQuery, useMeQuery, useSaveProductMutation, useUploadImageMutation } from '../../store/api';
import { errorMessage, rupeesToPaise } from '../../lib/format';
import { CATEGORIES, type Category, type Product, type ProductImage } from '../../types';
import { ErrorBox, Spinner } from '../../components/ui';

const MAX_IMAGES = 6;
const MAX_BYTES = 5 * 1024 * 1024;

interface FormState {
  name: string;
  description: string;
  category: Category;
  brand: string;
  price: string; // rupees, as typed
  mrp: string;
  stock: string;
  images: ProductImage[];
}

const toForm = (p?: Product): FormState => ({
  name: p?.name ?? '',
  description: p?.description ?? '',
  category: p?.category ?? 'electronics',
  brand: p?.brand ?? '',
  price: p ? String(p.price / 100) : '',
  mrp: p?.mrp ? String(p.mrp / 100) : '',
  stock: p ? String(p.stock) : '0',
  images: p?.images ?? [],
});

function Form({ product }: { product?: Product }) {
  const navigate = useNavigate();
  const { data: user } = useMeQuery();
  const [form, setForm] = useState<FormState>(() => toForm(product));
  const [save, saving] = useSaveProductMutation();
  const [upload, uploading] = useUploadImageMutation();
  const [error, setError] = useState('');
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));

  const addImage = async (file: File | undefined) => {
    setError('');
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return setError('Use a JPEG, PNG or WebP image.');
    if (file.size > MAX_BYTES) return setError('Image is too large (max 5 MB).');
    try {
      const img = await upload(file).unwrap();
      setForm((f) => ({ ...f, images: [...f.images, img] }));
    } catch (err) {
      setError(errorMessage(err, 'Upload failed'));
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const price = rupeesToPaise(form.price);
    const mrp = form.mrp.trim() ? rupeesToPaise(form.mrp) : null;
    const stock = Number(form.stock);
    if (price === null || price < 100) return setError('Price must be at least ₹1.');
    if (mrp !== null && mrp < price) return setError('MRP must be at least the price (or leave it empty).');
    if (!Number.isInteger(stock) || stock < 0) return setError('Stock must be a whole number.');
    try {
      await save({
        id: product?.id,
        body: { name: form.name, description: form.description, category: form.category, brand: form.brand, price, mrp, stock, images: form.images },
      }).unwrap();
      navigate('/admin/products');
    } catch (err) {
      setError(errorMessage(err, 'Could not save'));
    }
  };

  return (
    <form onSubmit={submit} className="card max-w-3xl space-y-4 p-6">
      <h2 className="text-xl font-bold">{product ? `Edit: ${product.name}` : 'New product'}</h2>
      <div>
        <label htmlFor="p-name" className="label">
          Name
        </label>
        <input id="p-name" className="input" required minLength={2} maxLength={120} value={form.name} onChange={(e) => set('name', e.target.value)} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="p-brand" className="label">
            Brand
          </label>
          <input id="p-brand" className="input" required maxLength={40} value={form.brand} onChange={(e) => set('brand', e.target.value)} />
        </div>
        <div>
          <label htmlFor="p-category" className="label">
            Category
          </label>
          <select id="p-category" className="input" value={form.category} onChange={(e) => set('category', e.target.value as Category)}>
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="p-price" className="label">
            Price (₹)
          </label>
          <input id="p-price" className="input" required inputMode="decimal" value={form.price} onChange={(e) => set('price', e.target.value)} />
        </div>
        <div>
          <label htmlFor="p-mrp" className="label">
            MRP (₹, optional)
          </label>
          <input id="p-mrp" className="input" inputMode="decimal" value={form.mrp} onChange={(e) => set('mrp', e.target.value)} />
        </div>
        <div>
          <label htmlFor="p-stock" className="label">
            Stock
          </label>
          <input id="p-stock" className="input" type="number" min={0} required value={form.stock} onChange={(e) => set('stock', e.target.value)} />
        </div>
      </div>
      <div>
        <label htmlFor="p-description" className="label">
          Description
        </label>
        <textarea id="p-description" className="input min-h-32" required minLength={10} maxLength={4000} value={form.description} onChange={(e) => set('description', e.target.value)} />
      </div>
      <fieldset>
        <legend className="label">Images (first one is the cover)</legend>
        <div className="flex flex-wrap gap-3">
          {form.images.map((img, i) => (
            <div key={img.url} className="relative">
              <img src={img.url} alt={`Product image ${i + 1}`} className="h-24 w-24 rounded-lg object-cover" />
              <button type="button" onClick={() => set('images', form.images.filter((x) => x.url !== img.url))} aria-label={`Remove image ${i + 1}`} className="absolute -right-2 -top-2 h-6 w-6 rounded-full bg-rose-600 text-xs text-white">
                ✕
              </button>
            </div>
          ))}
          {form.images.length < MAX_IMAGES && (
            <label className="flex h-24 w-24 cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-300 text-xs text-slate-500 hover:border-brand-600 dark:border-slate-700">
              {uploading.isLoading ? 'Uploading…' : '+ Add image'}
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={uploading.isLoading || user?.readOnly} onChange={(e) => addImage(e.target.files?.[0]).finally(() => (e.target.value = ''))} />
            </label>
          )}
        </div>
      </fieldset>
      {error && <ErrorBox>{error}</ErrorBox>}
      <div className="flex gap-3">
        <button className="btn-primary" disabled={saving.isLoading || uploading.isLoading}>
          {saving.isLoading ? 'Saving…' : 'Save product'}
        </button>
        <button type="button" className="btn-secondary" onClick={() => navigate('/admin/products')}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export function ProductFormPage() {
  const { id } = useParams();
  const isNew = !id || id === 'new';
  const { data, isLoading, isError } = useAdminProductQuery(id ?? '', { skip: isNew });
  if (isNew) return <Form />;
  if (isLoading) return <Spinner />;
  if (isError || !data) return <ErrorBox>Product not found.</ErrorBox>;
  return <Form key={data.id} product={data} />;
}
