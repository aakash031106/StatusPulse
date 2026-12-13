import { Router } from 'express';
import { z } from 'zod';
import * as overviewController from '../controllers/overviewController.js';
import { requireAuth } from '../middleware/auth.js';
import { requirePermission } from '../middleware/requireRole.js';
import { validate } from '../middleware/validate.js';

const overviewStatsQuery = z
  .object({
    period: z.enum(['24h', '7d', '30d']).default('7d'),
  })
  .strict();

const router = Router();

router.use(requireAuth);

router.get('/', requirePermission('dashboard:read'), overviewController.getOverview);
router.get(
  '/stats',
  requirePermission('dashboard:read'),
  validate({ query: overviewStatsQuery }),
  overviewController.getOverviewStats
);

export default router;
