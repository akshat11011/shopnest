/**
 * Seed a real database (e.g. MongoDB Atlas):
 *   MONGODB_URI=... npm run seed            # only if the database is empty
 *   MONGODB_URI=... npm run seed -- --reset # wipe and re-seed
 * Optional: ADMIN_EMAIL + ADMIN_PASSWORD create a full (not read-only) admin account.
 */
import mongoose from 'mongoose';
import { seedDatabase } from '../src/seed';

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('Set MONGODB_URI to the database to seed');
  await mongoose.connect(uri);
  console.log(`[seed] connected to ${mongoose.connection.name}`);
  await seedDatabase({ reset: process.argv.includes('--reset') });
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
