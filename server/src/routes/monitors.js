import { Router } from 'express';
import * as monitorController from '../controllers/monitorController.js';
import { requireAuth } from '../middleware/auth.js';
import { requirePermission } from '../middleware/requireRole.js';
import { validate } from '../middleware/validate.js';
import { idParamSchema } from '../validators/common.js';
import {
  checksQuerySchema,
  createMonitorSchema,
  listMonitorsQuerySchema,
  statsQuerySchema,
  updateMonitorSchema,
} from '../validators/monitor.js';

const router = Router();

router.use(requireAuth);

router.post(
  '/',
  requirePermission('monitor:write'),
  validate({ body: createMonitorSchema }),
  monitorController.createMonitor
);
router.get(
  '/',
  requirePermission('monitor:read'),
  validate({ query: listMonitorsQuerySchema }),
  monitorController.listMonitors
);
router.get(
  '/:id',
  requirePermission('monitor:read'),
  validate({ params: idParamSchema }),
  monitorController.getMonitor
);
router.patch(
  '/:id',
  requirePermission('monitor:write'),
  validate({ params: idParamSchema, body: updateMonitorSchema }),
  monitorController.updateMonitor
);
router.delete(
  '/:id',
  requirePermission('monitor:delete'),
  validate({ params: idParamSchema }),
  monitorController.deleteMonitor
);
router.get(
  '/:id/checks',
  requirePermission('monitor:read'),
  validate({ params: idParamSchema, query: checksQuerySchema }),
  monitorController.getMonitorChecks
);
router.get(
  '/:id/stats',
  requirePermission('monitor:read'),
  validate({ params: idParamSchema, query: statsQuerySchema }),
  monitorController.getMonitorStats
);

export default router;
