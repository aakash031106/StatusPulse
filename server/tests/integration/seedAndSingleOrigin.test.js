import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { resetEnvCache } from '../../src/config/env.js';
import { CheckResult } from '../../src/models/CheckResult.js';
import { Incident } from '../../src/models/Incident.js';
import { Monitor } from '../../src/models/Monitor.js';
import { User } from '../../src/models/User.js';
import { Workspace } from '../../src/models/Workspace.js';
import { seedDatabase } from '../../src/scripts/seed.js';
import { clearTestDb, startTestDb, stopTestDb } from '../helpers/dbHelper.js';

describe('Idempotent Seed & Demo Endpoints', () => {
  let app;

  beforeAll(async () => {
    await startTestDb();
    app = createApp();
  });

  beforeEach(async () => {
    await clearTestDb();
    resetEnvCache();
  });

  afterAll(async () => {
    await stopTestDb();
  });

  it('seeds demo workspace, 4 roles, monitors, checks, and incidents idempotently', async () => {
    await seedDatabase({ baseDemoUrl: 'http://localhost:5000' });
    await seedDatabase({ baseDemoUrl: 'http://localhost:5000' });

    expect(await Workspace.countDocuments({})).toBe(1);
    expect(await User.countDocuments({})).toBe(4);
    expect(await Monitor.countDocuments({})).toBe(5);
    expect(await Incident.countDocuments({})).toBe(2);
    expect(await CheckResult.countDocuments({})).toBeGreaterThan(0);

    // Public status page works for seeded demo workspace
    const pub = await request(app).get('/api/public/status/acme-cloud-demo');
    expect(pub.status).toBe(200);
    expect(pub.body.monitors.length).toBe(4); // 4 public monitors, 1 private hidden
  });

  it('exposes controlled demo endpoints and /api/health', async () => {
    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.body.status).toBe('ok');
    expect(health.body.database).toBe('connected');

    const healthy = await request(app).get('/api/demo/healthy');
    expect(healthy.status).toBe(200);
    expect(healthy.body.status).toBe('ok');

    const errRes = await request(app).get('/api/demo/error');
    expect(errRes.status).toBe(500);
  });
});
