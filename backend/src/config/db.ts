import mongoose from 'mongoose';
import { env } from './env';

/**
 * Connects to MongoDB. Placing an order uses a multi-document transaction, which needs a
 * replica set: MongoDB Atlas is one. With no MONGODB_URI in development, we start a
 * throwaway in-memory replica set so the project runs with zero setup.
 */
export async function connectDB(): Promise<{ inMemory: boolean }> {
  mongoose.set('strictQuery', true);
  let uri = env.mongoUri;
  let inMemory = false;
  if (!uri) {
    const { MongoMemoryReplSet } = await import('mongodb-memory-server');
    const replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    uri = replSet.getUri('shopnest');
    inMemory = true;
    console.log('[db] no MONGODB_URI set: using an in-memory MongoDB (data resets on restart)');
  }
  await mongoose.connect(uri);
  console.log(`[db] connected to ${mongoose.connection.name}`);
  return { inMemory };
}
