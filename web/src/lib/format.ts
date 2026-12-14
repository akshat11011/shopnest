const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: 0 });

/** 129900 paise → "₹1,299". Indian digit grouping (₹1,00,000). */
export function formatPrice(paise: number) {
  return inr.format(paise / 100);
}

/** Percentage off the MRP, or null when there is no real discount. */
export function discountPercent(price: number, mrp: number | null) {
  if (!mrp || mrp <= price) return null;
  return Math.round(((mrp - price) / mrp) * 100);
}

export function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** "₹1,299" typed by an admin → 129900 paise. Returns null for invalid input. */
export function rupeesToPaise(input: string) {
  const n = Number(input.replace(/[₹,\s]/g, ''));
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}

export const STATUS_LABEL = {
  pending: 'Awaiting payment',
  paid: 'Paid',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
} as const;

/** Message from an RTK Query error (our API always sends { message }). */
export function errorMessage(error: unknown, fallback = 'Something went wrong') {
  if (error && typeof error === 'object' && 'data' in error) {
    const data = (error as { data?: { message?: string } }).data;
    if (data?.message) return data.message;
  }
  if (error && typeof error === 'object' && 'status' in error && (error as { status: unknown }).status === 'FETCH_ERROR') {
    return 'Could not reach the server. Check your connection.';
  }
  return fallback;
}
