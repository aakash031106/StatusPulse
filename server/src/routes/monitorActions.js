import { Router } from 'express';
import * as monitorController from '../controllers/monitorController.js';
import { requireAuth } from '../middleware/auth.js';
import { checkNowRateLimiter } from '../middleware/rateLimit.js';
import { requirePermission } from '../middleware/requireRole.js';
import { validate } from '../middleware/validate.js';
import { idParamSchema } from '../validators/common.js';

const router = Router();

router.use(requireAuth);

router.post(
  '/:id/pause',
  requirePermission('monitor:control'),
  validate({ params: idParamSchema }),
  monitorController.pauseMonitor
);
router.post(
  '/:id/resume',
  requirePermission('monitor:control'),
  validate({ params: idParamSchema }),
  monitorController.resumeMonitor
);
router.post(
  '/:id/check-now',
  requirePermission('monitor:control'),
  checkNowRateLimiter,
  validate({ params: idParamSchema }),
  monitorController.checkMonitorNow
);

export default router;
