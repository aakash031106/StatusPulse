import dns from 'node:dns';
import mongoose from 'mongoose';
import { logger } from './logger.js';

let listenersRegistered = false;

function registerConnectionListeners() {
  if (listenersRegistered) return;
  listenersRegistered = true;

  mongoose.connection.on('error', (err) => {
    logger.error({ err: err?.message }, 'MongoDB connection error');
  });
  mongoose.connection.on('disconnected', () => {
    logger.warn('MongoDB disconnected');
  });
  mongoose.connection.on('reconnected', () => {
    logger.info('MongoDB reconnected');
  });
}

export async function connectDb(uri, { maxAttempts = 3, retryDelayMs = 2000 } = {}) {
  mongoose.set('strictQuery', true);
  registerConnectionListeners();

  let lastError;
  let appliedDnsFallback = false;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      await mongoose.connect(uri, {
        serverSelectionTimeoutMS: 10000,
        maxPoolSize: 20,
      });
      logger.info('Connected to MongoDB');
      return;
    } catch (err) {
      lastError = err;
      const isSrvRefused =
        err?.syscall === 'querySrv' &&
        (err?.code === 'ECONNREFUSED' || err?.code === 'ETIMEOUT' || err?.code === 'ESERVFAIL');

      if (isSrvRefused && !appliedDnsFallback) {
        appliedDnsFallback = true;
        logger.warn(
          { code: err.code },
          'Local DNS refused SRV lookup for mongodb+srv; falling back to public DNS (8.8.8.8, 1.1.1.1)'
        );
        dns.setServers(['8.8.8.8', '1.1.1.1']);
        // Retry immediately without counting against retry delay
        attempt -= 1;
        continue;
      }

      logger.warn(
        { attempt, maxAttempts, err: err?.message },
        'MongoDB connection attempt failed'
      );
      if (attempt < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
      }
    }
  }

  throw lastError;
}

export async function disconnectDb() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    logger.info('Disconnected from MongoDB');
  }
}
