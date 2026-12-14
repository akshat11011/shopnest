import type { Checkout, User } from '../types';

interface RazorpayResponse {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}
interface RazorpayInstance {
  open(): void;
  on(event: 'payment.failed', handler: (r: { error: { description?: string } }) => void): void;
}
declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

let loading: Promise<void> | null = null;

/** Loads Razorpay's checkout script once, only when someone actually pays. */
function loadScript() {
  loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve();
    s.onerror = () => {
      loading = null;
      reject(new Error('Could not load the payment window. Check your connection.'));
    };
    document.body.appendChild(s);
  });
  return loading;
}

/**
 * Opens Razorpay's payment window. Resolves with the payment proof (to verify on our server),
 * or null if the customer closed the window.
 */
export async function payWithRazorpay(checkout: Checkout, user: Pick<User, 'name' | 'email'>) {
  await loadScript();
  if (!window.Razorpay || !checkout.keyId) throw new Error('Payment window unavailable');
  return new Promise<{ paymentId: string; signature: string } | null>((resolve, reject) => {
    const rzp = new window.Razorpay!({
      key: checkout.keyId,
      amount: checkout.amount,
      currency: checkout.currency,
      order_id: checkout.providerOrderId,
      name: 'ShopNest',
      description: 'Test mode: no real money is charged',
      prefill: { name: user.name, email: user.email },
      theme: { color: '#0d9488' },
      handler: (r: RazorpayResponse) => resolve({ paymentId: r.razorpay_payment_id, signature: r.razorpay_signature }),
      modal: { ondismiss: () => resolve(null) },
    });
    rzp.on('payment.failed', (r) => reject(new Error(r.error.description ?? 'Payment failed')));
    rzp.open();
  });
}
