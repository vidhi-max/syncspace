import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { createApp } from '../src/app.js';

export const TEST_MONGO_URI =
  process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/syncspace_test';

export async function initTestApp() {
  if (mongoose.connection.readyState === 0) {
    await connectDB(TEST_MONGO_URI);
  }
  return createApp();
}

export async function clearTestDB() {
  if (mongoose.connection.readyState === 0) return;
  const collections = Object.values(mongoose.connection.collections);
  await Promise.all(collections.map((c) => c.deleteMany({})));
}

export async function closeTestDB() {
  await clearTestDB();
  await disconnectDB();
}
