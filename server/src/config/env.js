import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(__dirname, '..', '..');

const envCandidates =
  process.env.NODE_ENV === 'production'
    ? [path.join(serverRoot, '.env')]
    : [path.join(serverRoot, 'a.env'), path.join(serverRoot, '.env')];

for (const candidate of envCandidates) {
  if (fs.existsSync(candidate)) {
    dotenv.config({ path: candidate, quiet: true });
  }
}

const booleanString = z.enum(['true', 'false']).transform((v) => v === 'true');

const trustProxySchema = z
  .union([z.literal('true'), z.literal('false'), z.string().regex(/^\d+$/)])
  .transform((val) => {
    if (val === 'true') return 1;
    if (val === 'false') return 0;
    return Number.parseInt(val, 10);
  });

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']),
    PORT: z.coerce.number().int().min(1).max(65535),
    MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
    JWT_SECRET: z.string().min(1, 'JWT_SECRET is required'),
    PUBLIC_BASE_URL: z.string().url('PUBLIC_BASE_URL must be a valid URL'),
    CLIENT_ORIGIN: z.string().url('CLIENT_ORIGIN must be a valid URL'),
    TRUST_PROXY: trustProxySchema,
    RATE_LIMIT_ENABLED: booleanString,
    ALLOW_PRIVATE_TARGETS: booleanString,
    MAX_MONITORS_PER_WORKSPACE: z.coerce.number().int().min(1).max(100),
    ENABLE_DEMO_ENDPOINTS: z
      .enum(['true', 'false'])
      .optional()
      .transform((v) => (v === undefined ? undefined : v === 'true')),
    MONITOR_ENCRYPTION_KEY: z.string().min(32).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === 'production') {
      if (data.JWT_SECRET.length < 32) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_SECRET'],
          message: 'JWT_SECRET must be at least 32 characters in production',
        });
      }
      if (data.ALLOW_PRIVATE_TARGETS) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['ALLOW_PRIVATE_TARGETS'],
          message: 'ALLOW_PRIVATE_TARGETS must be false in production',
        });
      }
    }
  });

export function parseEnv(rawEnv = process.env) {
  const result = envSchema.safeParse(rawEnv);
  if (!result.success) {
    const formatted = result.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }
  const parsed = result.data;
  const demoEnabled =
    parsed.ENABLE_DEMO_ENDPOINTS !== undefined
      ? parsed.ENABLE_DEMO_ENDPOINTS
      : parsed.NODE_ENV !== 'production';

  return {
    ...parsed,
    ENABLE_DEMO_ENDPOINTS: demoEnabled,
    IS_PROD: parsed.NODE_ENV === 'production',
    IS_TEST: parsed.NODE_ENV === 'test',
  };
}

let cachedEnv = null;

export function getEnv() {
  if (!cachedEnv) {
    cachedEnv = parseEnv(process.env);
  }
  return cachedEnv;
}

export function resetEnvCache() {
  cachedEnv = null;
}
