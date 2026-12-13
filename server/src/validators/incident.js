import { z } from 'zod';
import { objectIdSchema, paginationFields, searchSchema } from './common.js';

export const listIncidentsQuerySchema = z
  .object({
    ...paginationFields,
    status: z.enum(['all', 'open', 'acknowledged', 'resolved']).default('all'),
    monitorId: objectIdSchema.optional(),
    search: searchSchema,
  })
  .strict();

export const acknowledgeIncidentSchema = z
  .object({
    message: z.string().trim().max(500).optional(),
  })
  .strict()
  .default({});

export const addIncidentNoteSchema = z
  .object({
    message: z.string().trim().min(1, 'Note message is required').max(1000),
  })
  .strict();

export const resolveIncidentSchema = z
  .object({
    message: z.string().trim().max(500).optional(),
  })
  .strict()
  .default({});
