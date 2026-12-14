import { useEffect, useRef, useState } from 'react';
import { errorMessage, formatPrice } from '../lib/format';

/** Stand-in for Razorpay's window when the shop runs without Razorpay keys (demo / development). */
export function DemoPaymentDialog({ amount, onPay, onCancel }: { amount: number; onPay: () => Promise<void>; onCancel: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const payRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    payRef.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onCancel();
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [busy, onCancel]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="pay-title" className="card w-full max-w-sm p-6 shadow-2xl">
        <p className="text-xs font-semibold uppercase tracking-wide text-amber-600">Demo payment · test mode</p>
        <h2 id="pay-title" className="mt-1 text-xl font-bold">
          Pay {formatPrice(amount)}
        </h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          No real money moves. The server signs this payment exactly like Razorpay does, and verifies the signature before marking the order paid.
        </p>
        {error && <p className="mt-3 text-sm text-rose-600">{error}</p>}
        <div className="mt-6 flex gap-3">
          <button className="btn-secondary flex-1" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button
            ref={payRef}
            className="btn-primary flex-1"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError('');
              try {
                await onPay();
              } catch (err) {
                setError(errorMessage(err, 'Payment failed'));
                setBusy(false);
              }
            }}
          >
            {busy ? 'Paying…' : 'Pay now'}
          </button>
        </div>
      </div>
    </div>
  );
}
