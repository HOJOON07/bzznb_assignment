import mongoose from 'mongoose';

import { env } from '../config/env';

export async function connectMongo(): Promise<void> {
  mongoose.set('strictQuery', true);
  await mongoose.connect(env.mongoUri);
  console.log(`📦 MongoDB connected: ${env.mongoUri}`);
}

export async function disconnectMongo(): Promise<void> {
  await mongoose.disconnect();
}
