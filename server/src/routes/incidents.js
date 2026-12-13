import { Router } from 'express';
import * as incidentController from '../controllers/incidentController.js';
import { requireAuth } from '../middleware/auth.js';
import { requirePermission } from '../middleware/requireRole.js';
import { validate } from '../middleware/validate.js';
import { idParamSchema } from '../validators/common.js';
import {
  acknowledgeIncidentSchema,
  addIncidentNoteSchema,
  listIncidentsQuerySchema,
  resolveIncidentSchema,
} from '../validators/incident.js';

const router = Router();

router.use(requireAuth);

router.get(
  '/',
  requirePermission('incident:read'),
  validate({ query: listIncidentsQuerySchema }),
  incidentController.listIncidents
);
router.get(
  '/:id',
  requirePermission('incident:read'),
  validate({ params: idParamSchema }),
  incidentController.getIncident
);
router.post(
  '/:id/acknowledge',
  requirePermission('incident:write'),
  validate({ params: idParamSchema, body: acknowledgeIncidentSchema }),
  incidentController.acknowledgeIncident
);
router.post(
  '/:id/notes',
  requirePermission('incident:write'),
  validate({ params: idParamSchema, body: addIncidentNoteSchema }),
  incidentController.addIncidentNote
);
router.post(
  '/:id/resolve',
  requirePermission('incident:write'),
  validate({ params: idParamSchema, body: resolveIncidentSchema }),
  incidentController.resolveIncident
);

export default router;
