import { Router } from 'express';
import { publicRateLimiter } from '../middleware/rateLimit.js';

const router = Router();

router.use(publicRateLimiter);

router.get('/healthy', (_req, res) => {
  res.status(200).json({
    demo: true,
    status: 'ok',
    service: 'demo-target-healthy',
    timestamp: new Date().toISOString(),
  });
});

router.get('/error', (_req, res) => {
  res.status(500).json({
    demo: true,
    status: 'error',
    message: 'Simulated 500 Internal Server Error',
  });
});

router.get('/slow', async (req, res) => {
  const requested = Number.parseInt(String(req.query.delayMs || '2500'), 10);
  const delayMs = Number.isFinite(requested)
    ? Math.max(50, Math.min(requested, 15000))
    : 2500;
  await new Promise((resolve) => setTimeout(resolve, delayMs));
  res.status(200).json({
    demo: true,
    status: 'ok',
    delayedMs: delayMs,
  });
});

router.get('/unavailable', (_req, res) => {
  res.status(503).json({
    demo: true,
    status: 'unavailable',
    message: 'Simulated 503 Service Unavailable',
  });
});

router.get('/mismatch', (_req, res) => {
  res.status(200).json({
    demo: true,
    status: 'degraded',
    message: 'Unexpected response payload for assertion testing',
  });
});

router.post('/echo', (req, res) => {
  res.status(200).json({
    demo: true,
    status: 'ok',
    receivedKeys: req.body && typeof req.body === 'object' ? Object.keys(req.body) : [],
  });
});

export default router;
