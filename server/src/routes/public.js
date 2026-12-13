import { Router } from 'express';
import * as publicController from '../controllers/publicController.js';
import { publicRateLimiter } from '../middleware/rateLimit.js';
import { validate } from '../middleware/validate.js';
import { slugParamSchema } from '../validators/public.js';

const router = Router();

router.get(
  '/status/:slug',
  publicRateLimiter,
  validate({ params: slugParamSchema }),
  publicController.getPublicStatus
);

export default router;
