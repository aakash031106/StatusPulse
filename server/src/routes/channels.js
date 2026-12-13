import { Router } from 'express';
import * as channelController from '../controllers/channelController.js';
import { requireAuth } from '../middleware/auth.js';
import { requirePermission } from '../middleware/requireRole.js';
import { validate } from '../middleware/validate.js';
import { createChannelSchema, updateChannelSchema } from '../validators/channel.js';
import { idParamSchema } from '../validators/common.js';

const router = Router();

router.use(requireAuth);

router.get('/', requirePermission('channel:read'), channelController.listChannels);
router.post(
  '/',
  requirePermission('channel:write'),
  validate({ body: createChannelSchema }),
  channelController.createChannel
);
router.patch(
  '/:id',
  requirePermission('channel:write'),
  validate({ params: idParamSchema, body: updateChannelSchema }),
  channelController.updateChannel
);
router.delete(
  '/:id',
  requirePermission('channel:write'),
  validate({ params: idParamSchema }),
  channelController.deleteChannel
);

export default router;
