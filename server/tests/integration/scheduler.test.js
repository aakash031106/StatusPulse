import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { claimDueMonitor, createScheduler } from '../../src/jobs/scheduler.js';
import { Monitor } from '../../src/models/Monitor.js';
import { User } from '../../src/models/User.js';
import { Workspace } from '../../src/models/Workspace.js';
import { clearTestDb, startTestDb, stopTestDb } from '../helpers/dbHelper.js';

describe('Background Scheduler atomic claims, lock expiration, and shutdown', () => {
  beforeAll(async () => {
    await startTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
  });

  afterAll(async () => {
    await stopTestDb();
  });

  async function seedMonitors(count = 2) {
    const ws = await Workspace.create({ name: 'Sched WS', slug: 'sched-ws-1234' });
    const user = await User.create({
      name: 'Sched User',
      email: 'sched@example.com',
      passwordHash: 'hash',
      workspaceId: ws._id,
      role: 'owner',
    });

    const docs = [];
    for (let i = 0; i < count; i += 1) {
      docs.push(
        await Monitor.create({
          workspaceId: ws._id,
          name: `Monitor ${i + 1}`,
          url: 'https://example.com/health',
          status: 'active',
          nextCheckAt: new Date(Date.now() - 5000),
          createdBy: user._id,
        })
      );
    }
    return docs;
  }

  it('claims due monitors atomically so concurrent workers never claim the same monitor', async () => {
    await seedMonitors(1);
    const now = new Date();
    const [claim1, claim2] = await Promise.all([
      claimDueMonitor(now, 30000),
      claimDueMonitor(now, 30000),
    ]);

    const claimed = [claim1, claim2].filter(Boolean);
    expect(claimed.length).toBe(1);
  });

  it('reclaims monitors whose lock has expired', async () => {
    const [m] = await seedMonitors(1);
    await Monitor.updateOne(
      { _id: m._id },
      { $set: { lockedUntil: new Date(Date.now() - 1000) } }
    );

    const reclaimed = await claimDueMonitor(new Date(), 30000);
    expect(reclaimed).not.toBeNull();
    expect(String(reclaimed._id)).toBe(String(m._id));
  });

  it('prevents overlapping ticks and waits for active checks on graceful shutdown', async () => {
    await seedMonitors(1);
    let executions = 0;
    const scheduler = createScheduler({
      tickMs: 20,
      concurrency: 1,
      checkRunner: async (mon) => {
        executions += 1;
        await new Promise((r) => setTimeout(r, 120));
        await Monitor.updateOne(
          { _id: mon._id },
          { $set: { nextCheckAt: new Date(Date.now() + 60000), lockedUntil: null } }
        );
      },
    });

    scheduler.start();
    await new Promise((r) => setTimeout(r, 60));
    await scheduler.stop({ timeoutMs: 2000 });

    expect(executions).toBe(1);
    expect(scheduler.activeCount()).toBe(0);
  });
});
