import { z } from 'zod';

export const objectIdSchema = z
  .string()
  .regex(/^[a-f\d]{24}$/i, 'Must be a valid 24-character hex identifier');

export const idParamSchema = z
  .object({
    id: objectIdSchema,
  })
  .strict();

export function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export const searchSchema = z.string().trim().max(60, 'Search query max 60 characters').optional();

export const paginationFields = {
  page: z.coerce.number().int().min(1).max(1000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};
