import { createApp } from './app';
import { connectDB } from './config/db';
import { env } from './config/env';
import { expireStaleOrders } from './services/orders';
import { seedDatabase } from './seed';
import { payments } from './services/payments';

async function main() {
  const { inMemory } = await connectDB();
  // A fresh database starts empty: fill it with the demo catalog (in-memory always; a real one if
  // SEED_IF_EMPTY=true, e.g. Docker Compose). seedDatabase does nothing if products already exist.
  if (inMemory || process.env.SEED_IF_EMPTY === 'true') await seedDatabase({ quiet: !process.env.SEED_IF_EMPTY });

  const app = createApp();
  app.listen(env.port, () => {
    console.log(`[api] ShopNest API on http://localhost:${env.port} (payments: ${payments().name})`);
  });

  // Release stock held by orders that were never paid.
  setInterval(() => {
    expireStaleOrders()
      .then((n) => n && console.log(`[orders] released stock from ${n} unpaid order(s)`))
      .catch((err) => console.error('[orders] expiry failed', err));
  }, 5 * 60_000).unref();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
