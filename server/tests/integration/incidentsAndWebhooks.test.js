import http from 'node:http';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { resetEnvCache } from '../../src/config/env.js';
import { runSingleMonitorCheck } from '../../src/jobs/checker.js';
import { Monitor } from '../../src/models/Monitor.js';
import { openIncidentIfNeeded } from '../../src/services/incident.js';
import { clearDeliveredEventCache } from '../../src/services/notification.js';
import { verifyWebhookSignature } from '../../src/utils/hmac.js';
import { clearTestDb, startTestDb, stopTestDb } from '../helpers/dbHelper.js';

describe('Incidents, Partial Unique Index, Public Status Page, and Signed Webhooks', () => {
  let app;
  let webhookServer;
  let targetServer;
  let webhookUrl;
  let targetUrl;
  let targetMode = 'down';
  const receivedWebhooks = [];

  beforeAll(async () => {
    await startTestDb();

    targetServer = http.createServer((_req, res) => {
      if (targetMode === 'down') {
        res.writeHead(500);
        res.end('fail');
        return;
      }
      res.writeHead(200);
      res.end('ok');
    });
    await new Promise((resolve) => targetServer.listen(0, '127.0.0.1', resolve));
    targetUrl = `http://127.0.0.1:${targetServer.address().port}/probe`;

    webhookServer = http.createServer((req, res) => {
      const chunks = [];
      req.on('data', (chunk) => chunks.push(chunk));
      req.on('end', () => {
        receivedWebhooks.push({
          headers: req.headers,
          rawBody: Buffer.concat(chunks).toString('utf8'),
        });
        res.writeHead(200);
        res.end('received');
      });
    });
    await new Promise((resolve) => webhookServer.listen(0, '127.0.0.1', resolve));
    webhookUrl = `http://127.0.0.1:${webhookServer.address().port}/hook`;

    app = createApp();
  });

  beforeEach(async () => {
    await clearTestDb();
    clearDeliveredEventCache();
    receivedWebhooks.length = 0;
    targetMode = 'down';
    process.env.ALLOW_PRIVATE_TARGETS = 'true';
    resetEnvCache();
  });

  afterAll(async () => {
    targetServer?.close();
    webhookServer?.close();
    await stopTestDb();
  });

  it('auto-opens incident at failureThreshold, prevents duplicate active incidents, delivers signed webhook, and auto-resolves on recovery', async () => {
    const agent = request.agent(app);
    const reg = await agent.post('/api/auth/register').send({
      name: 'Inc Owner',
      email: 'inc@example.com',
      password: 'StrongPassword123!',
      workspaceName: 'Incidence Co',
    });
    const slug = reg.body.user.workspace.slug;

    // Enable public status page
    await agent.patch('/api/workspace').send({
      statusPage: { enabled: true, title: 'Incidence Co Status', description: 'Live status' },
    });

    // Create webhook channel and capture one-time secret
    const chRes = await agent.post('/api/channels').send({
      name: 'Ops Hook',
      url: webhookUrl,
      events: ['incident.opened', 'incident.resolved'],
    });
    expect(chRes.status).toBe(201);
    const webhookSecret = chRes.body.channel.secret;
    expect(webhookSecret).toMatch(/^[a-f0-9]{64}$/);

    // Subsequent GET /api/channels must NOT expose secret
    const listCh = await agent.get('/api/channels');
    expect(listCh.body.channels[0].secret).toBeUndefined();

    // Create monitor with failureThreshold=2, recoveryThreshold=2
    const monRes = await agent.post('/api/monitors').send({
      name: 'Core Gateway',
      url: targetUrl,
      failureThreshold: 2,
      recoveryThreshold: 2,
      isPublic: true,
    });
    const monitorId = monRes.body.monitor.id;

    // Fail twice -> opens incident
    await agent.post(`/api/monitors/${monitorId}/check-now`);
    await agent.post(`/api/monitors/${monitorId}/check-now`);

    const incList = await agent.get('/api/incidents');
    expect(incList.body.items.length).toBe(1);
    const inc = incList.body.items[0];
    expect(inc.status).toBe('open');
    expect(inc.isActive).toBe(true);

    // Partial unique index prevents duplicate active incident on concurrent calls
    const monitorDoc = await Monitor.findById(monitorId).lean();
    const dupAttempt = await openIncidentIfNeeded({
      workspaceId: monitorDoc.workspaceId,
      monitor: monitorDoc,
      cause: 'concurrent failure',
      checkedAt: new Date(),
    });
    expect(dupAttempt.created).toBe(false);

    // Acknowledge + add note
    const ackRes = await agent.post(`/api/incidents/${inc.id}/acknowledge`).send({});
    expect(ackRes.status).toBe(200);
    expect(ackRes.body.incident.status).toBe('acknowledged');

    const noteRes = await agent.post(`/api/incidents/${inc.id}/notes`).send({
      message: 'Restarting upstream node',
    });
    expect(noteRes.status).toBe(200);
    expect(noteRes.body.incident.timeline.some((t) => t.type === 'note')).toBe(true);

    // Check public status page does NOT expose internal monitor URL
    const pubRes = await request(app).get(`/api/public/status/${slug}`);
    expect(pubRes.status).toBe(200);
    expect(pubRes.body.overallStatus).toBe('major_outage');
    expect(pubRes.body.monitors[0].url).toBeUndefined();

    // Recover target -> pass 2 checks -> auto-resolves incident
    targetMode = 'ok';
    const freshMon1 = await Monitor.findById(monitorId).lean();
    await runSingleMonitorCheck(freshMon1);
    const freshMon2 = await Monitor.findById(monitorId).lean();
    await runSingleMonitorCheck(freshMon2);

    const resolvedInc = await agent.get(`/api/incidents/${inc.id}`);
    expect(resolvedInc.body.incident.status).toBe('resolved');
    expect(resolvedInc.body.incident.autoResolved).toBe(true);

    // Wait briefly for async webhook deliveries
    await new Promise((r) => setTimeout(r, 250));
    expect(receivedWebhooks.length).toBe(2);
    for (const hook of receivedWebhooks) {
      const sigHeader = hook.headers['x-statuspulse-signature'];
      const hex = String(sigHeader).replace(/^sha256=/, '');
      expect(verifyWebhookSignature(webhookSecret, hook.rawBody, hex)).toBe(true);
    }
  });
});
