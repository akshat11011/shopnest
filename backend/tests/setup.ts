import os from 'os';
import path from 'path';
import mongoose from 'mongoose';
import { randomUUID } from 'crypto';
import { afterAll, afterEach, beforeAll } from 'vitest';

process.env.NODE_ENV = 'test';
process.env.UPLOAD_DIR = path.join(os.tmpdir(), 'shopnest-test-uploads');

beforeAll(async () => {
  const uri = process.env.TEST_MONGO_URI;
  if (!uri) throw new Error('TEST_MONGO_URI not set (globalSetup did not run)');
  await mongoose.connect(uri, { dbName: `test-${randomUUID()}` });
  await mongoose.connection.syncIndexes(); // unique + text indexes must exist before the tests run
});

afterEach(async () => {
  const collections = await mongoose.connection.db!.collections();
  await Promise.all(collections.map((c) => c.deleteMany({})));
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});
