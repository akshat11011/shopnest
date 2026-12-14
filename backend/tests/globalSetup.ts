import { MongoMemoryReplSet } from 'mongodb-memory-server';

/** A throwaway in-memory MongoDB. A replica set, because placing an order uses a transaction. */
export default async function globalSetup() {
  const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.TEST_MONGO_URI = mongo.getUri();
  return async () => {
    await mongo.stop();
  };
}
