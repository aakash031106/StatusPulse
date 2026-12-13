import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { resetEnvCache } from '../../src/config/env.js';

let mongod = null;

export async function startTestDb() {
  resetEnvCache();
  mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri();
  process.env.MONGODB_URI = uri;
  await mongoose.connect(uri);
  // Ensure partial unique & TTL indexes are built before tests assert uniqueness
  await Promise.all(
    Object.values(mongoose.models).map((model) => model.createIndexes())
  );
  return uri;
}

export async function clearTestDb() {
  const collections = mongoose.connection.collections;
  await Promise.all(
    Object.values(collections).map((collection) => collection.deleteMany({}))
  );
}

export async function stopTestDb() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (mongod) {
    await mongod.stop();
    mongod = null;
  }
}
