import bcrypt from 'bcryptjs';
import { connectDb, disconnectDb } from '../config/db.js';
import { getEnv } from '../config/env.js';
import { toUtcDayStart } from '../domain/buckets.js';
import { runDailyRollup } from '../jobs/rollup.js';
import { CheckResult } from '../models/CheckResult.js';
import { Incident } from '../models/Incident.js';
import { Monitor } from '../models/Monitor.js';
import { User } from '../models/User.js';
import { Workspace } from '../models/Workspace.js';

const DEMO_WORKSPACE_SLUG = 'acme-cloud-demo';
const DEMO_PASSWORD = 'DemoPassword123!';

export const DEMO_ACCOUNTS = [
  { name: 'Olivia Owner', email: 'owner@demo.statuspulse.dev', role: 'owner' },
  { name: 'Alex Admin', email: 'admin@demo.statuspulse.dev', role: 'admin' },
  { name: 'Morgan Member', email: 'member@demo.statuspulse.dev', role: 'member' },
  { name: 'Victor Viewer', email: 'viewer@demo.statuspulse.dev', role: 'viewer' },
];

export async function seedDatabase({ baseDemoUrl = 'http://localhost:5000' } = {}) {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to seed demo credentials and demo data in production');
  }
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);

  const workspace = await Workspace.findOneAndUpdate(
    { slug: DEMO_WORKSPACE_SLUG },
    {
      $setOnInsert: {
        name: 'Acme Cloud Services (Demo)',
        slug: DEMO_WORKSPACE_SLUG,
        statusPage: {
          enabled: true,
          title: 'Acme Cloud Services Status',
          description:
            'Synthetic demonstration workspace showing API uptime, latency, and incident timelines.',
        },
      },
    },
    { upsert: true, returnDocument: 'after' }
  );

  let ownerUser = null;
  for (const acct of DEMO_ACCOUNTS) {
    const user = await User.findOneAndUpdate(
      { email: acct.email },
      {
        $setOnInsert: {
          name: acct.name,
          email: acct.email,
          passwordHash,
          workspaceId: workspace._id,
          role: acct.role,
        },
      },
      { upsert: true, returnDocument: 'after' }
    );
    if (acct.role === 'owner') {
      ownerUser = user;
    }
  }

  const monitorDefinitions = [
    {
      name: 'Core Authentication API [Demo]',
      url: `${baseDemoUrl}/api/demo/healthy`,
      method: 'GET',
      expectedStatus: { min: 200, max: 299 },
      assertContains: '"status":"ok"',
      intervalSec: 60,
      status: 'active',
      lastStatus: 'operational',
      lastLatencyMs: 42,
      consecutiveFailures: 0,
      consecutiveSuccesses: 12,
      isPublic: true,
    },
    {
      name: 'Public Checkout Gateway [Demo]',
      url: `${baseDemoUrl}/api/demo/slow?delayMs=350`,
      method: 'GET',
      expectedStatus: { min: 200, max: 299 },
      assertContains: '',
      intervalSec: 300,
      status: 'active',
      lastStatus: 'operational',
      lastLatencyMs: 356,
      consecutiveFailures: 0,
      consecutiveSuccesses: 8,
      isPublic: true,
    },
    {
      name: 'Webhook Ingestion Endpoint [Demo]',
      url: `${baseDemoUrl}/api/demo/echo`,
      method: 'POST',
      body: '{"event":"ping"}',
      expectedStatus: { min: 200, max: 299 },
      assertContains: '',
      intervalSec: 300,
      status: 'active',
      lastStatus: 'operational',
      lastLatencyMs: 64,
      consecutiveFailures: 0,
      consecutiveSuccesses: 10,
      isPublic: true,
    },
    {
      name: 'Legacy Analytics Worker [Demo]',
      url: `${baseDemoUrl}/api/demo/error`,
      method: 'GET',
      expectedStatus: { min: 200, max: 299 },
      assertContains: '',
      intervalSec: 60,
      status: 'active',
      lastStatus: 'down',
      lastLatencyMs: 28,
      consecutiveFailures: 4,
      consecutiveSuccesses: 0,
      isPublic: true,
    },
    {
      name: 'Internal Staging Sandbox [Demo]',
      url: `${baseDemoUrl}/api/demo/mismatch`,
      method: 'GET',
      expectedStatus: { min: 200, max: 299 },
      assertContains: '"status":"ok"',
      intervalSec: 900,
      status: 'paused',
      lastStatus: 'degraded',
      lastLatencyMs: 51,
      consecutiveFailures: 1,
      consecutiveSuccesses: 0,
      isPublic: false,
    },
  ];

  const monitors = [];
  for (const def of monitorDefinitions) {
    const monitor = await Monitor.findOneAndUpdate(
      { workspaceId: workspace._id, name: def.name },
      {
        $setOnInsert: {
          ...def,
          workspaceId: workspace._id,
          createdBy: ownerUser._id,
          lastCheckedAt: new Date(),
          nextCheckAt: new Date(Date.now() + def.intervalSec * 1000),
        },
      },
      { upsert: true, returnDocument: 'after' }
    );
    monitors.push(monitor);
  }

  // Only seed synthetic CheckResults if this demo workspace has none yet (idempotency)
  const existingChecksCount = await CheckResult.countDocuments({ workspaceId: workspace._id });
  if (existingChecksCount === 0) {
    const now = Date.now();
    const checksToInsert = [];

    for (const m of monitors) {
      for (let dayOffset = 14; dayOffset >= 0; dayOffset -= 1) {
        const dayBase = toUtcDayStart(new Date(now - dayOffset * 24 * 60 * 60 * 1000)).getTime();
        for (let slot = 0; slot < 6; slot += 1) {
          const checkedAt = new Date(dayBase + slot * 4 * 60 * 60 * 1000 + 15 * 60 * 1000);
          if (checkedAt.getTime() > now) continue;

          const isDownMonitor = m.lastStatus === 'down' && dayOffset === 0 && slot >= 3;
          const isOk = !isDownMonitor && !(dayOffset === 3 && slot === 2 && m.name.includes('Checkout'));

          checksToInsert.push({
            monitorId: m._id,
            workspaceId: workspace._id,
            checkedAt,
            ok: isOk,
            statusCode: isOk ? 200 : 500,
            latencyMs: isOk ? (m.lastLatencyMs || 50) + (slot * 7) : 120,
            errorType: isOk ? null : 'HTTP_ERROR',
            errorMessage: isOk ? null : 'Expected status 200-299, received 500',
          });
        }
      }
    }

    if (checksToInsert.length > 0) {
      await CheckResult.insertMany(checksToInsert);
    }

    await runDailyRollup({ daysBack: 15 });
  }

  // Seed sample resolved & active incidents idempotently
  const checkoutMonitor = monitors.find((m) => m.name.includes('Checkout'));
  const downMonitor = monitors.find((m) => m.name.includes('Legacy Analytics'));

  const existingIncidentsCount = await Incident.countDocuments({ workspaceId: workspace._id });
  if (existingIncidentsCount === 0 && checkoutMonitor && downMonitor) {
    const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
    const resolvedAt = new Date(threeDaysAgo.getTime() + 18 * 60 * 1000);
    await Incident.create({
      workspaceId: workspace._id,
      monitorId: checkoutMonitor._id,
      title: `${checkoutMonitor.name} is down`,
      status: 'resolved',
      isActive: false,
      startedAt: threeDaysAgo,
      acknowledgedAt: new Date(threeDaysAgo.getTime() + 5 * 60 * 1000),
      acknowledgedBy: ownerUser._id,
      resolvedAt,
      resolvedBy: null,
      autoResolved: true,
      cause: 'Expected status 200-299, received 502',
      timeline: [
        {
          type: 'detected',
          message: 'Incident opened after 3 consecutive failures: HTTP 502',
          authorId: null,
          at: threeDaysAgo,
        },
        {
          type: 'acknowledged',
          message: 'Investigating upstream payment gateway latency spike',
          authorId: ownerUser._id,
          at: new Date(threeDaysAgo.getTime() + 5 * 60 * 1000),
        },
        {
          type: 'recovered',
          message: 'Monitor passed 2 consecutive health checks',
          authorId: null,
          at: resolvedAt,
        },
        {
          type: 'resolved',
          message: 'Incident automatically resolved upon monitor recovery',
          authorId: null,
          at: resolvedAt,
        },
      ],
    });

    const activeStart = new Date(Date.now() - 25 * 60 * 1000);
    await Incident.create({
      workspaceId: workspace._id,
      monitorId: downMonitor._id,
      title: `${downMonitor.name} is down`,
      status: 'open',
      isActive: true,
      startedAt: activeStart,
      cause: 'Expected status 200-299, received 500',
      timeline: [
        {
          type: 'detected',
          message: 'Incident opened after 3 consecutive failures: Expected status 200-299, received 500',
          authorId: null,
          at: activeStart,
        },
      ],
    });
  }

  return {
    workspaceSlug: workspace.slug,
    accounts: DEMO_ACCOUNTS.map((a) => ({ email: a.email, role: a.role })),
  };
}

const isDirectRun =
  process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('/scripts/seed.js');

if (isDirectRun) {
  (async () => {
    const env = getEnv();
    if (env.IS_PROD) {
      throw new Error('Refusing to run demo seed script when NODE_ENV=production');
    }
    await connectDb(env.MONGODB_URI);
    const result = await seedDatabase({ baseDemoUrl: env.PUBLIC_BASE_URL });
    console.log('Seed completed successfully:', JSON.stringify(result, null, 2));
    await disconnectDb();
  })().catch(async (err) => {
    console.error('Seed failed:', err);
    await disconnectDb();
    process.exit(1);
  });
}
