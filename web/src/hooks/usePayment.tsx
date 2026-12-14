import { useState } from 'react';
import { useMeQuery, useMockPayMutation, useVerifyPaymentMutation } from '../store/api';
import { payWithRazorpay } from '../lib/razorpay';
import { DemoPaymentDialog } from '../components/DemoPaymentDialog';
import type { Checkout } from '../types';

type Proof = { paymentId: string; signature: string };

/**
 * Pay for an order: opens Razorpay (or the demo dialog), then asks OUR server to verify the
 * signature. Only the server can mark an order as paid.
 */
export function usePayment() {
  const { data: user } = useMeQuery();
  const [mockPay] = useMockPayMutation();
  const [verify] = useVerifyPaymentMutation();
  const [demo, setDemo] = useState<{ orderId: string; amount: number; resolve: (p: Proof | null) => void } | null>(null);

  async function pay(orderId: string, checkout: Checkout): Promise<'paid' | 'dismissed'> {
    const proof =
      checkout.provider === 'razorpay'
        ? await payWithRazorpay(checkout, user ?? { name: '', email: '' })
        : await new Promise<Proof | null>((resolve) => setDemo({ orderId, amount: checkout.amount, resolve }));
    if (!proof) return 'dismissed';
    await verify({ id: orderId, ...proof }).unwrap();
    return 'paid';
  }

  const dialog = demo && (
    <DemoPaymentDialog
      amount={demo.amount}
      onPay={async () => {
        const proof = await mockPay(demo.orderId).unwrap();
        demo.resolve(proof);
        setDemo(null);
      }}
      onCancel={() => {
        demo.resolve(null);
        setDemo(null);
      }}
    />
  );

  return { pay, dialog };
}
