import { createHmac, randomBytes, timingSafeEqual } from 'crypto';
import Razorpay from 'razorpay';
import { env } from '../config/env';

export interface CheckoutSession {
  provider: 'razorpay' | 'mock';
  providerOrderId: string;
  amount: number; // paise
  currency: 'INR';
  keyId: string | null; // public key for the browser checkout (Razorpay only)
}

export interface PaymentProof {
  providerOrderId: string;
  paymentId: string;
  signature: string;
}

/** HMAC-SHA256 of "order_id|payment_id", compared in constant time (no timing leaks). */
export function signatureMatches(secret: string, proof: PaymentProof) {
  const expected = createHmac('sha256', secret).update(`${proof.providerOrderId}|${proof.paymentId}`).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(proof.signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

interface PaymentProvider {
  name: 'razorpay' | 'mock';
  /** Public key the browser checkout needs (Razorpay only). */
  publicKey: string | null;
  createOrder(amount: number, receipt: string): Promise<CheckoutSession>;
  verify(proof: PaymentProof): boolean;
}

/** Razorpay (test or live keys). Amounts are in paise. */
function razorpayProvider(keyId: string, keySecret: string): PaymentProvider {
  const client = new Razorpay({ key_id: keyId, key_secret: keySecret });
  return {
    name: 'razorpay',
    publicKey: keyId,
    async createOrder(amount, receipt) {
      const order = await client.orders.create({ amount, currency: 'INR', receipt });
      return { provider: 'razorpay', providerOrderId: order.id, amount, currency: 'INR', keyId };
    },
    verify: (proof) => signatureMatches(keySecret, proof),
  };
}

/**
 * Used when no Razorpay keys are configured (local development, tests, demos).
 * It signs payments exactly like Razorpay does, so the same verification code runs.
 */
const MOCK_SECRET = randomBytes(32).toString('hex');
export const mockProvider: PaymentProvider & { pay(providerOrderId: string): PaymentProof } = {
  name: 'mock',
  publicKey: null,
  async createOrder(amount) {
    return { provider: 'mock', providerOrderId: `mock_order_${randomBytes(8).toString('hex')}`, amount, currency: 'INR', keyId: null };
  },
  verify: (proof) => signatureMatches(MOCK_SECRET, proof),
  pay(providerOrderId) {
    const paymentId = `mock_pay_${randomBytes(8).toString('hex')}`;
    const signature = createHmac('sha256', MOCK_SECRET).update(`${providerOrderId}|${paymentId}`).digest('hex');
    return { providerOrderId, paymentId, signature };
  },
};

let provider: PaymentProvider | null = null;
export function payments(): PaymentProvider {
  provider ??= env.razorpay.keyId && env.razorpay.keySecret ? razorpayProvider(env.razorpay.keyId, env.razorpay.keySecret) : mockProvider;
  return provider;
}
