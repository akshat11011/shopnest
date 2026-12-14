import path from 'path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import { env } from './config/env';
import { csrfGuard } from './middleware/csrf';
import { apiLimiter } from './middleware/rateLimit';
import { errorHandler, notFound } from './middleware/error';
import { authRouter } from './routes/auth';
import { productsRouter } from './routes/products';
import { uploadsRouter } from './routes/uploads';
import { cartRouter } from './routes/cart';
import { ordersRouter } from './routes/orders';
import { adminRouter } from './routes/admin';
import { payments } from './services/payments';

export function createApp() {
  const app = express();
  app.set('trust proxy', env.trustProxy); // real client IPs behind Vercel/Render, for rate limiting
  app.disable('x-powered-by');

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } })); // images may be shown on other origins
  app.use(cors({ origin: env.clientOrigins, credentials: true })); // credentials = allow cookies
  if (!env.isTest) app.use(morgan(env.isProd ? 'combined' : 'dev'));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  // Files: product images uploaded in development, and the demo catalog's images.
  const files = { maxAge: '7d', immutable: true }; // misses fall through to the API routes / 404
  app.use('/api/uploads', express.static(path.resolve(env.uploadDir), files));
  app.use('/api/static', express.static(path.resolve(__dirname, '../public'), files));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, payments: payments().name });
  });

  app.use('/api', apiLimiter, csrfGuard);
  app.use('/api/auth', authRouter);
  app.use('/api/products', productsRouter);
  app.use('/api/uploads', uploadsRouter);
  app.use('/api/cart', cartRouter);
  app.use('/api/orders', ordersRouter);
  app.use('/api/admin', adminRouter);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
