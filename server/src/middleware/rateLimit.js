import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import { getEnv } from '../config/env.js';

function createLimiter({ windowMs, max, keyGenerator, message }) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: () => !getEnv().RATE_LIMIT_ENABLED,
    keyGenerator,
    handler: (_req, res) => {
      res.status(429).json({
        error: {
          code: 'RATE_LIMITED',
          message,
          details: {},
        },
      });
    },
  });
}

export const authRateLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyGenerator: (req) => ipKeyGenerator(req.ip || '127.0.0.1'),
  message: 'Too many authentication attempts. Please try again later.',
});

export const checkNowRateLimiter = createLimiter({
  windowMs: 60 * 1000,
  max: 10,
  keyGenerator: (req) => (req.user?.id ? `user:${req.user.id}` : ipKeyGenerator(req.ip || '127.0.0.1')),
  message: 'Manual check rate limit exceeded. Please wait a minute before retrying.',
});

export const publicRateLimiter = createLimiter({
  windowMs: 60 * 1000,
  max: 60,
  keyGenerator: (req) => ipKeyGenerator(req.ip || '127.0.0.1'),
  message: 'Too many requests. Please slow down.',
});
