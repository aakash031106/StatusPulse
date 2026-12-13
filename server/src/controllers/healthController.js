import mongoose from 'mongoose';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getHealth = asyncHandler(async (_req, res) => {
  const readyState = mongoose.connection.readyState;
  const dbConnected = readyState === 1;
  const status = dbConnected ? 'ok' : 'degraded';

  res.status(dbConnected ? 200 : 503).json({
    status,
    service: 'statuspulse',
    database: dbConnected ? 'connected' : 'disconnected',
    uptimeSec: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});
