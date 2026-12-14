import 'dotenv/config';

const isProd = process.env.NODE_ENV === 'production';

/** A required value, with an optional fallback that is only allowed outside production. */
function required(name: string, devFallback?: string): string {
  const value = process.env[name] || (isProd ? undefined : devFallback);
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

const list = (v: string | undefined) => (v ?? '').split(',').map((s) => s.trim()).filter(Boolean);

export const env = {
  isProd,
  isTest: process.env.NODE_ENV === 'test',
  port: Number(process.env.PORT ?? 4200),
  /** Empty in development = start a throwaway in-memory MongoDB (see db.ts). */
  mongoUri: isProd ? required('MONGODB_URI') : (process.env.MONGODB_URI ?? ''),
  accessSecret: required('JWT_ACCESS_SECRET', 'dev-access-secret'),
  refreshSecret: required('JWT_REFRESH_SECRET', 'dev-refresh-secret'),
  accessTtlSeconds: 15 * 60, // short-lived: limits damage if one leaks
  refreshTtlDays: 7,
  /** Browser origins allowed to call the API (CORS + CSRF origin check). */
  clientOrigins: list(process.env.CLIENT_ORIGIN ?? 'http://localhost:5173'),
  /** Number of proxies in front of the app (Vercel rewrite + Render = 2), for correct client IPs in rate limiting. */
  trustProxy: Number(process.env.TRUST_PROXY ?? (isProd ? 2 : 0)),
  razorpay: { keyId: process.env.RAZORPAY_KEY_ID ?? '', keySecret: process.env.RAZORPAY_KEY_SECRET ?? '' },
  cloudinaryUrl: process.env.CLOUDINARY_URL ?? '',
  uploadDir: process.env.UPLOAD_DIR ?? 'uploads',
  /** Unpaid orders release their reserved stock after this long. */
  pendingOrderTtlMinutes: Number(process.env.PENDING_ORDER_TTL_MINUTES ?? 30),
};
