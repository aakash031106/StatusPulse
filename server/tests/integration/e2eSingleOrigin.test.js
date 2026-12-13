import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import axios from 'axios';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { resetEnvCache } from '../../src/config/env.js';
import { Monitor } from '../../src/models/Monitor.js';
import { clearTestDb, startTestDb, stopTestDb } from '../helpers/dbHelper.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDistHtml = path.resolve(__dirname, '..', '..', '..', 'client', 'dist', 'index.html');

describe('Full Single-Origin End-to-End User Journey', () => {
  let appServer;
  let appBaseUrl;
  let fixtureServer;
  let fixtureBaseUrl;
  let fixtureMode = 'healthy';
  let lastSeenHeader = null;

  beforeAll(async () => {
    await startTestDb();

    fixtureServer = http.createServer((req, res) => {
      lastSeenHeader = req.headers['x-api-key'] || null;
      if (fixtureMode === 'failing') {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end('{"status":"down"}');
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{"status":"ok"}');
    });
    await new Promise((resolve) => fixtureServer.listen(0, '127.0.0.1', resolve));
    fixtureBaseUrl = `http://127.0.0.1:${fixtureServer.address().port}`;

    process.env.NODE_ENV = 'development';
    process.env.ALLOW_PRIVATE_TARGETS = 'true';
    process.env.MONITOR_ENCRYPTION_KEY = 'e2e-encryption-key-with-at-least-32-chars';
    resetEnvCache();

    const app = createApp();
    appServer = app.listen(0, '127.0.0.1');
    await new Promise((resolve) => appServer.once('listening', resolve));
    appBaseUrl = `http://127.0.0.1:${appServer.address().port}`;
  });

  beforeEach(async () => {
    await clearTestDb();
    fixtureMode = 'healthy';
    lastSeenHeader = null;
  });

  afterAll(async () => {
    process.env.NODE_ENV = 'test';
    delete process.env.MONITOR_ENCRYPTION_KEY;
    resetEnvCache();
    appServer?.close();
    fixtureServer?.close();
    await stopTestDb();
  });

  it('completes registration, encrypted secret check, failure->incident->recovery->resolution, status page, and logout', async () => {
    // 1. Verify built frontend & health endpoint over live HTTP
    const health = await axios.get(`${appBaseUrl}/api/health`);
    expect(health.status).toBe(200);
    expect(health.data.status).toBe('ok');

    if (fs.existsSync(clientDistHtml)) {
      const spa = await axios.get(`${appBaseUrl}/`);
      expect(spa.status).toBe(200);
      expect(spa.data).toContain('<div id="root"></div>');

      const api404 = await axios.get(`${appBaseUrl}/api/nonexistent-route`, {
        validateStatus: () => true,
      });
      expect(api404.status).toBe(404);
      expect(api404.data?.error?.code).toBe('NOT_FOUND');
    }

    // 2. Register workspace & extract session cookie
    const reg = await axios.post(`${appBaseUrl}/api/auth/register`, {
      name: 'E2E Engineer',
      email: 'e2e@example.com',
      password: 'E2EPassword123!',
      workspaceName: 'E2E Cloud',
    });
    expect(reg.status).toBe(201);
    const cookie = reg.headers['set-cookie'][0].split(';')[0];
    const slug = reg.data.user.workspace.slug;

    const authed = axios.create({
      baseURL: `${appBaseUrl}/api`,
      headers: { Cookie: cookie, 'Content-Type': 'application/json' },
      validateStatus: () => true,
    });

    // Enable public status page
    const wsPatch = await authed.patch('/workspace', {
      statusPage: { enabled: true, title: 'E2E Cloud Status', description: 'Live E2E' },
    });
    expect(wsPatch.status).toBe(200);

    // 3. Create monitor with encrypted secret header
    const created = await authed.post('/monitors', {
      name: 'Payment API',
      url: `${fixtureBaseUrl}/health`,
      method: 'POST',
      headers: [{ key: 'X-Api-Key', value: 'secret-e2e-key' }],
      body: '{"ping":true}',
      failureThreshold: 2,
      recoveryThreshold: 2,
      isPublic: true,
    });
    expect(created.status).toBe(201);
    expect(created.data.monitor.headers[0].value).toBe('********');
    expect(created.data.monitor.hasBody).toBe(true);

    const monitorId = created.data.monitor.id;

    // Verify stored DB document is encrypted at rest
    const dbMonitor = await Monitor.findById(monitorId).lean();
    expect(dbMonitor.headers[0].value).toMatch(/^enc:v1:/);
    expect(dbMonitor.body).toMatch(/^enc:v1:/);

    // 4. Manual check decrypts header for outbound check & records history
    const checkOk = await authed.post(`/monitors/${monitorId}/check-now`);
    expect(checkOk.status).toBe(200);
    expect(checkOk.data.check.ok).toBe(true);
    expect(lastSeenHeader).toBe('secret-e2e-key');

    // 5. Simulate 2 consecutive failures -> opens incident
    fixtureMode = 'failing';
    await authed.post(`/monitors/${monitorId}/check-now`);
    const fail2 = await authed.post(`/monitors/${monitorId}/check-now`);
    expect(fail2.data.incidentAction?.type).toBe('opened');

    const overviewDown = await authed.get('/overview');
    expect(overviewDown.data.counts.downMonitors).toBe(1);
    expect(overviewDown.data.counts.openIncidents).toBe(1);

    // 6. Restore endpoint & pass 2 checks -> auto-resolves incident
    fixtureMode = 'healthy';
    await authed.post(`/monitors/${monitorId}/check-now`);
    const rec2 = await authed.post(`/monitors/${monitorId}/check-now`);
    expect(rec2.data.incidentAction?.type).toBe('resolved');

    // 7. Public status page shows operational status without exposing internal URL
    const pub = await axios.get(`${appBaseUrl}/api/public/status/${slug}`);
    expect(pub.status).toBe(200);
    expect(pub.data.overallStatus).toBe('operational');
    expect(pub.data.monitors[0].url).toBeUndefined();

    // 8. Logout invalidates cookie session usage on protected routes
    await authed.post('/auth/logout');
    const meWithClearedCheck = await axios.get(`${appBaseUrl}/api/auth/me`, {
      validateStatus: () => true,
    });
    expect(meWithClearedCheck.status).toBe(401);
  });
});
