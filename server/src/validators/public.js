import { z } from 'zod';

export const slugParamSchema = z
  .object({
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .min(1)
      .max(80)
      .regex(/^[a-z0-9-]+$/, 'Invalid workspace status slug'),
  })
  .strict();
