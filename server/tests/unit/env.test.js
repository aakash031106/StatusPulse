import { describe, expect, it } from 'vitest';
import { parseEnv } from '../../src/config/env.js';

const validProdBase = {
  NODE_ENV: 'production',
  PORT: '5000',
  MONGODB_URI: 'mongodb+srv://user:pass@cluster.mongodb.net/statuspulse',
  JWT_SECRET: 'a-very-strong-production-secret-minimum-32-chars',
  PUBLIC_BASE_URL: 'https://statuspulse.onrender.com',
  CLIENT_ORIGIN: 'https://statuspulse.onrender.com',
  TRUST_PROXY: '1',
  RATE_LIMIT_ENABLED: 'true',
  ALLOW_PRIVATE_TARGETS: 'false',
  MAX_MONITORS_PER_WORKSPACE: '25',
};

describe('env configuration validation', () => {
  it('accepts valid production configuration', () => {
    const parsed = parseEnv(validProdBase);
    expect(parsed.IS_PROD).toBe(true);
    expect(parsed.TRUST_PROXY).toBe(1);
    expect(parsed.ENABLE_DEMO_ENDPOINTS).toBe(false);
  });

  it('refuses production startup if JWT_SECRET is shorter than 32 characters', () => {
    expect(() =>
      parseEnv({ ...validProdBase, JWT_SECRET: 'too-short-secret' })
    ).toThrow(/32 characters/);
  });

  it('refuses production startup if ALLOW_PRIVATE_TARGETS is true', () => {
    expect(() =>
      parseEnv({ ...validProdBase, ALLOW_PRIVATE_TARGETS: 'true' })
    ).toThrow(/ALLOW_PRIVATE_TARGETS/);
  });

  it('refuses startup if required variables are missing', () => {
    const { MONGODB_URI: _omit, ...incomplete } = validProdBase;
    expect(() => parseEnv(incomplete)).toThrow(/Invalid environment configuration/);
  });
});
