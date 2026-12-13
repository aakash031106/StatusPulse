import http from 'node:http';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { resetEnvCache } from '../../src/config/env.js';
import { runDailyRollup } from '../../src/jobs/rollup.js';
import { clearTestDb, startTestDb, stopTestDb } from '../helpers/dbHelper.js';

describe('Monitors CRUD, Secret Masking, Check-Now, Analytics, and Rollups', () => {
  let app;
  let targetServer;
  let baseUrl;
  let mode = 'ok';

  beforeAll(async () => {
    await startTestDb();
    targetServer = http.createServer((req, res) => {
      if (mode === 'redirect') {
        res.writeHead(302, { Location: 'https://example.com' });
        res.end();
        return;
      }
      if (mode === 'error') {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end('{"status":"down"}');
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{"status":"ok"}');
    });
    await new Promise((resolve) => targetServer.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${targetServer.address().port}`;
    app = createApp();
  });

  beforeEach(async () => {
    await clearTestDb();
    mode = 'ok';
    process.env.ALLOW_PRIVATE_TARGETS = 'false';
    resetEnvCache();
  });

  afterAll(async () => {
    targetServer?.close();
    await stopTestDb();
  });

  async function registerOwner() {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send({
      name: 'Monitor Owner',
      email: 'm-owner@example.com',
      password: 'StrongPassword123!',
      workspaceName: 'Mon WS',
    });
    return agent;
  }

  it('rejects private/SSRF URLs when ALLOW_PRIVATE_TARGETS=false', async () => {
    const agent = await registerOwner();
    const res = await agent.post('/api/monitors').send({
      name: 'SSRF Attempt',
      url: 'http://169.254.169.254/latest/meta-data',
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_MONITOR_URL');
  });

  it('masks headers & body and retains stored secrets on PATCH', async () => {
    const agent = await registerOwner();
    const created = await agent.post('/api/monitors').send({
      name: 'Secret API',
      url: 'https://api.example.com/v1/health',
      method: 'POST',
      headers: [{ key: 'Authorization', value: 'Bearer top-secret-token' }],
      body: '{"secret":"payload"}',
    });

    expect(created.status).toBe(201);
    expect(created.body.monitor.headers).toEqual([{ key: 'Authorization', value: '********' }]);
    expect(created.body.monitor.hasBody).toBe(true);
    expect(created.body.monitor.body).toBeUndefined();

    // Updating with masked value preserves the underlying stored value
    const updated = await agent.patch(`/api/monitors/${created.body.monitor.id}`).send({
      name: 'Secret API Renamed',
      headers: [{ key: 'Authorization', value: '********' }],
    });
    expect(updated.status).toBe(200);
    expect(updated.body.monitor.name).toBe('Secret API Renamed');
    expect(updated.body.monitor.headers).toEqual([{ key: 'Authorization', value: '********' }]);
    expect(updated.body.monitor.hasBody).toBe(true);
  });

  it('executes check-now, rejects redirects, records check history, stats, overview, and daily rollups', async () => {
    process.env.ALLOW_PRIVATE_TARGETS = 'true';
    resetEnvCache();
    const agent = await registerOwner();

    const created = await agent.post('/api/monitors').send({
      name: 'Local Test Target',
      url: `${baseUrl}/health`,
      method: 'GET',
      assertContains: '"status":"ok"',
    });
    expect(created.status).toBe(201);
    const id = created.body.monitor.id;

    // 1. Successful check-now
    const check1 = await agent.post(`/api/monitors/${id}/check-now`);
    expect(check1.status).toBe(200);
    expect(check1.body.check.ok).toBe(true);
    expect(check1.body.check.statusCode).toBe(200);

    // 2. Redirect rejection
    mode = 'redirect';
    const checkRedir = await agent.post(`/api/monitors/${id}/check-now`);
    expect(checkRedir.status).toBe(200);
    expect(checkRedir.body.check.ok).toBe(false);
    expect(checkRedir.body.check.errorType).toBe('INVALID_RESPONSE');

    // 3. Check history & stats
    const history = await agent.get(`/api/monitors/${id}/checks`);
    expect(history.status).toBe(200);
    expect(history.body.items.length).toBe(2);

    const stats = await agent.get(`/api/monitors/${id}/stats?period=24h`);
    expect(stats.status).toBe(200);
    expect(stats.body.summary.totalChecks).toBe(2);
    expect(stats.body.summary.okChecks).toBe(1);
    expect(stats.body.summary.uptimePercentage).toBe(50);

    // 4. Overview & idempotent daily rollup
    const overview = await agent.get('/api/overview');
    expect(overview.status).toBe(200);
    expect(overview.body.counts.totalMonitors).toBe(1);
    expect(overview.body.metrics24h.totalChecks).toBe(2);

    const rollup1 = await runDailyRollup({ daysBack: 1 });
    const rollup2 = await runDailyRollup({ daysBack: 1 });
    expect(rollup1.matchedCount + rollup1.upsertedCount).toBeGreaterThanOrEqual(1);
    expect(rollup2.modifiedCount).toBe(0);
  });
});
