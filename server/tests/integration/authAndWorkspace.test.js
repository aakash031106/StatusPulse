import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { resetEnvCache } from '../../src/config/env.js';
import { clearTestDb, startTestDb, stopTestDb } from '../helpers/dbHelper.js';

describe('Authentication, RBAC, Workspace Isolation, and Security Controls', () => {
  let app;

  beforeAll(async () => {
    await startTestDb();
    app = createApp();
  });

  beforeEach(async () => {
    await clearTestDb();
    process.env.RATE_LIMIT_ENABLED = 'false';
    resetEnvCache();
  });

  afterAll(async () => {
    await stopTestDb();
  });

  it('registers workspace + owner, sets HTTP-only cookie, logs out, and logs in', async () => {
    const agent = request.agent(app);

    const reg = await agent.post('/api/auth/register').send({
      name: 'Alice Owner',
      email: 'alice@example.com',
      password: 'StrongPassword123!',
      workspaceName: 'Alice Labs',
    });

    expect(reg.status).toBe(201);
    expect(reg.body.user.role).toBe('owner');
    expect(reg.body.user.passwordHash).toBeUndefined();
    expect(reg.headers['set-cookie'][0]).toContain('sp_token=');
    expect(reg.headers['set-cookie'][0]).toContain('HttpOnly');

    const meRes = await agent.get('/api/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe('alice@example.com');
    expect(meRes.body.user.workspace.slug).toMatch(/^alice-labs-[a-f0-9]{4}$/);

    const logoutRes = await agent.post('/api/auth/logout');
    expect(logoutRes.status).toBe(200);

    const meAfterLogout = await agent.get('/api/auth/me');
    expect(meAfterLogout.status).toBe(401);

    // Identical error for wrong email and wrong password
    const badEmail = await agent.post('/api/auth/login').send({
      email: 'nobody@example.com',
      password: 'StrongPassword123!',
    });
    const badPass = await agent.post('/api/auth/login').send({
      email: 'alice@example.com',
      password: 'WrongPassword123!',
    });
    expect(badEmail.status).toBe(401);
    expect(badPass.status).toBe(401);
    expect(badEmail.body.error.message).toBe(badPass.body.error.message);

    const goodLogin = await agent.post('/api/auth/login').send({
      email: 'alice@example.com',
      password: 'StrongPassword123!',
    });
    expect(goodLogin.status).toBe(200);
  });

  it('enforces cross-workspace isolation (404) and viewer RBAC restrictions', async () => {
    const ownerA = request.agent(app);
    const ownerB = request.agent(app);

    await ownerA.post('/api/auth/register').send({
      name: 'Owner A',
      email: 'a@example.com',
      password: 'StrongPassword123!',
      workspaceName: 'Workspace A',
    });
    await ownerB.post('/api/auth/register').send({
      name: 'Owner B',
      email: 'b@example.com',
      password: 'StrongPassword123!',
      workspaceName: 'Workspace B',
    });

    const createdMonitor = await ownerA.post('/api/monitors').send({
      name: 'WS A API',
      url: 'https://api.example.com/health',
      method: 'GET',
    });
    expect(createdMonitor.status).toBe(201);
    const monitorId = createdMonitor.body.monitor.id;

    // Cross-workspace access must return 404
    const crossGet = await ownerB.get(`/api/monitors/${monitorId}`);
    expect(crossGet.status).toBe(404);
    const crossDelete = await ownerB.delete(`/api/monitors/${monitorId}`);
    expect(crossDelete.status).toBe(404);

    // Add viewer in Workspace A and test permissions
    const addViewer = await ownerA.post('/api/workspace/members').send({
      name: 'Viewer A',
      email: 'viewer-a@example.com',
      password: 'ViewerPassword123!',
      role: 'viewer',
    });
    expect(addViewer.status).toBe(201);

    const viewerAgent = request.agent(app);
    await viewerAgent.post('/api/auth/login').send({
      email: 'viewer-a@example.com',
      password: 'ViewerPassword123!',
    });

    const viewerRead = await viewerAgent.get('/api/monitors');
    expect(viewerRead.status).toBe(200);

    const viewerWrite = await viewerAgent.post('/api/monitors').send({
      name: 'Forbidden',
      url: 'https://api.example.com/health',
    });
    expect(viewerWrite.status).toBe(403);
  });

  it('enforces origin checks, 415 JSON-only, $/. key rejection, and rate limits', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send({
      name: 'Sec Tester',
      email: 'sec@example.com',
      password: 'StrongPassword123!',
      workspaceName: 'Sec WS',
    });

    const badOrigin = await agent
      .post('/api/monitors')
      .set('Origin', 'https://evil.attacker.com')
      .send({ name: 'Test', url: 'https://api.example.com' });
    expect(badOrigin.status).toBe(403);
    expect(badOrigin.body.error.code).toBe('ORIGIN_NOT_ALLOWED');

    const badContentType = await agent
      .post('/api/monitors')
      .set('Content-Type', 'text/plain')
      .send('{"name":"Test"}');
    expect(badContentType.status).toBe(415);

    const mongoInjection = await agent
      .post('/api/monitors')
      .send({ name: 'Test', url: 'https://api.example.com', $where: '1==1' });
    expect(mongoInjection.status).toBe(400);

    // Rate limiting check
    process.env.RATE_LIMIT_ENABLED = 'true';
    resetEnvCache();
    const rateApp = createApp();
    let hit429 = false;
    for (let i = 0; i < 12; i += 1) {
      const res = await request(rateApp).post('/api/auth/login').send({
        email: 'sec@example.com',
        password: 'WrongPassword123!',
      });
      if (res.status === 429) {
        hit429 = true;
        break;
      }
    }
    expect(hit429).toBe(true);
  });
});
