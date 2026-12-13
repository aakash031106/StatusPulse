import { z } from 'zod';
import { paginationFields, searchSchema } from './common.js';

const headerItemSchema = z
  .object({
    key: z
      .string()
      .trim()
      .min(1, 'Header key cannot be empty')
      .max(128)
      .regex(/^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/, 'Invalid HTTP header name'),
    value: z.string().max(4096),
  })
  .strict();

const expectedStatusSchema = z
  .object({
    min: z.coerce.number().int().min(100).max(599),
    max: z.coerce.number().int().min(100).max(599),
  })
  .strict()
  .refine((v) => v.min <= v.max, {
    message: 'expectedStatus.min must be <= expectedStatus.max',
  });

const intervalSchema = z.coerce
  .number()
  .int()
  .refine((v) => v === 60 || v === 300 || v === 900, {
    message: 'intervalSec must be 60, 300, or 900',
  });

const monitorBaseFields = {
  name: z.string().trim().min(1, 'Monitor name is required').max(120),
  url: z.string().trim().min(1, 'URL is required').max(2048),
  method: z.enum(['GET', 'HEAD', 'POST']).default('GET'),
  headers: z.array(headerItemSchema).max(10, 'Maximum 10 headers allowed').default([]),
  body: z
    .string()
    .default('')
    .refine((val) => Buffer.byteLength(val, 'utf8') <= 10240, {
      message: 'Body cannot exceed 10 KB',
    }),
  expectedStatus: expectedStatusSchema.default({ min: 200, max: 299 }),
  assertContains: z.string().max(200).default(''),
  timeoutMs: z.coerce.number().int().min(1000).max(30000).default(10000),
  intervalSec: intervalSchema.default(60),
  failureThreshold: z.coerce.number().int().min(1).max(10).default(3),
  recoveryThreshold: z.coerce.number().int().min(1).max(10).default(2),
  isPublic: z.boolean().default(true),
};

export const createMonitorSchema = z
  .object(monitorBaseFields)
  .strict()
  .superRefine((data, ctx) => {
    if (data.body && data.body.length > 0 && data.method !== 'POST') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['body'],
        message: 'Request body is only allowed for POST monitors',
      });
    }
  });

export const updateMonitorSchema = z
  .object({
    name: monitorBaseFields.name.optional(),
    url: monitorBaseFields.url.optional(),
    method: z.enum(['GET', 'HEAD', 'POST']).optional(),
    headers: z.array(headerItemSchema).max(10).optional(),
    body: z
      .string()
      .refine((val) => Buffer.byteLength(val, 'utf8') <= 10240, {
        message: 'Body cannot exceed 10 KB',
      })
      .optional(),
    expectedStatus: expectedStatusSchema.optional(),
    assertContains: z.string().max(200).optional(),
    timeoutMs: z.coerce.number().int().min(1000).max(30000).optional(),
    intervalSec: intervalSchema.optional(),
    failureThreshold: z.coerce.number().int().min(1).max(10).optional(),
    recoveryThreshold: z.coerce.number().int().min(1).max(10).optional(),
    isPublic: z.boolean().optional(),
  })
  .strict();

export const listMonitorsQuerySchema = z
  .object({
    ...paginationFields,
    search: searchSchema,
    status: z.enum(['all', 'active', 'paused']).default('all'),
    lastStatus: z.enum(['all', 'unknown', 'operational', 'degraded', 'down']).default('all'),
    sortBy: z.enum(['createdAt', 'name', 'lastCheckedAt', 'lastLatencyMs']).default('createdAt'),
    sortOrder: z.enum(['asc', 'desc']).default('desc'),
  })
  .strict();

export const checksQuerySchema = z
  .object({
    ...paginationFields,
    period: z.enum(['24h', '7d', '30d', 'all']).default('24h'),
    ok: z.enum(['all', 'true', 'false']).default('all'),
  })
  .strict();

export const statsQuerySchema = z
  .object({
    period: z.enum(['24h', '7d', '30d', '90d']).default('24h'),
  })
  .strict();
