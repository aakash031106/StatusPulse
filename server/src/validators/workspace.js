import { z } from 'zod';
import { objectIdSchema } from './common.js';

export const updateWorkspaceSchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    statusPage: z
      .object({
        enabled: z.boolean().optional(),
        title: z.string().trim().max(120).optional(),
        description: z.string().trim().max(500).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export const addMemberSchema = z
  .object({
    name: z.string().trim().min(1, 'Name is required').max(100),
    email: z.string().trim().toLowerCase().email('Valid email is required').max(254),
    password: z
      .string()
      .min(10, 'Temporary password must be at least 10 characters')
      .max(72),
    role: z.enum(['admin', 'member', 'viewer']),
  })
  .strict();

export const updateMemberRoleSchema = z
  .object({
    role: z.enum(['admin', 'member', 'viewer']),
  })
  .strict();

export const memberIdParamSchema = z
  .object({
    userId: objectIdSchema,
  })
  .strict();
