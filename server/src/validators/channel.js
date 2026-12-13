import { z } from 'zod';

const eventEnum = z.enum(['incident.opened', 'incident.resolved']);

export const createChannelSchema = z
  .object({
    name: z.string().trim().min(1, 'Channel name is required').max(100),
    url: z.string().trim().min(1, 'Webhook URL is required').max(2048),
    events: z
      .array(eventEnum)
      .min(1, 'At least one event is required')
      .max(2)
      .default(['incident.opened', 'incident.resolved']),
    enabled: z.boolean().default(true),
  })
  .strict();

export const updateChannelSchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    url: z.string().trim().min(1).max(2048).optional(),
    events: z.array(eventEnum).min(1).max(2).optional(),
    enabled: z.boolean().optional(),
  })
  .strict();
