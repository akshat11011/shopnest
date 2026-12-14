import { Schema, model, type InferSchemaType } from 'mongoose';

export const CATEGORIES = ['electronics', 'fashion', 'home'] as const;

/** Prices are stored in paise (integers): money is never a floating-point number. */
const productSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true },
    description: { type: String, required: true },
    category: { type: String, enum: CATEGORIES, required: true },
    brand: { type: String, required: true, trim: true },
    price: { type: Number, required: true, min: 0 }, // paise
    mrp: { type: Number, min: 0 }, // original price, for "x% off"
    stock: { type: Number, required: true, min: 0 },
    images: { type: [{ url: String, publicId: String }], default: [] },
    ratingAvg: { type: Number, default: 0 },
    ratingCount: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true }, // "deleted" products stay for old orders
  },
  { timestamps: true },
);

// Full-text search across name, brand and description (name counts most).
productSchema.index({ name: 'text', brand: 'text', description: 'text' }, { weights: { name: 10, brand: 5, description: 1 } });
// Compound indexes matching the catalog's filters + sorts.
productSchema.index({ isActive: 1, category: 1, price: 1 });
productSchema.index({ isActive: 1, createdAt: -1 });
productSchema.index({ isActive: 1, ratingAvg: -1 });

export type Product = InferSchemaType<typeof productSchema>;
export const ProductModel = model('Product', productSchema);

export function toClientProduct(p: Product & { _id: unknown }) {
  return {
    id: String(p._id),
    name: p.name,
    slug: p.slug,
    description: p.description,
    category: p.category,
    brand: p.brand,
    price: p.price,
    mrp: p.mrp ?? null,
    stock: p.stock,
    images: (p.images ?? []).map((i) => ({ url: i.url!, publicId: i.publicId ?? null })),
    ratingAvg: Math.round(p.ratingAvg * 10) / 10,
    ratingCount: p.ratingCount,
    isActive: p.isActive,
  };
}

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
