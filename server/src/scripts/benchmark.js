import http from 'node:http';
import { performance } from 'node:perf_hooks';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createScheduler } from '../jobs/scheduler.js';
import { Monitor } from '../models/Monitor.js';
import { User } from '../models/User.js';
import { Workspace } from '../models/Workspace.js';

async function runBenchmark() {
  process.env.NODE_ENV = 'test';
  process.env.ALLOW_PRIVATE_TARGETS = 'true';
  process.env.PORT = '5000';
  process.env.MONGODB_URI = 'mongodb://localhost/bench';
  process.env.JWT_SECRET = 'benchmark-secret-at-least-32-chars-long';
  process.env.PUBLIC_BASE_URL = 'http://localhost:5000';
  process.env.CLIENT_ORIGIN = 'http://localhost:5173';
  process.env.TRUST_PROXY = '0';
  process.env.RATE_LIMIT_ENABLED = 'false';
  process.env.MAX_MONITORS_PER_WORKSPACE = '100';

  const targetServer = http.createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end('{"status":"ok"}');
  });
  await new Promise((resolve) => targetServer.listen(0, '127.0.0.1', resolve));
  const { port } = targetServer.address();

  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  try {
    const ws = await Workspace.create({ name: 'Bench WS', slug: 'bench-ws-1234' });
    const user = await User.create({
      name: 'Bench User',
      email: 'bench@example.com',
      passwordHash: 'hash',
      workspaceId: ws._id,
      role: 'owner',
    });

    const monitorCount = 25;
    const docs = Array.from({ length: monitorCount }, (_, idx) => ({
      workspaceId: ws._id,
      name: `Bench Monitor ${idx + 1}`,
      url: `http://127.0.0.1:${port}/health`,
      method: 'GET',
      intervalSec: 60,
      nextCheckAt: new Date(Date.now() - 1000),
      createdBy: user._id,
    }));
    await Monitor.insertMany(docs);

    const scheduler = createScheduler({ tickMs: 50, concurrency: 5 });
    const start = performance.now();

    // Run ticks until all 25 monitors are checked
    scheduler.start();
    while (true) {
      const remaining = await Monitor.countDocuments({ lastCheckedAt: null });
      if (remaining === 0) break;
      await new Promise((r) => setTimeout(r, 40));
    }
    await scheduler.stop();

    const elapsedMs = Math.round(performance.now() - start);
    console.log(
      `BENCHMARK: Checked ${monitorCount} monitors with concurrency=5 in ${elapsedMs}ms (${Math.round((monitorCount / elapsedMs) * 1000)} checks/sec)`
    );
  } finally {
    await mongoose.disconnect();
    await mongod.stop();
    targetServer.close();
  }
}

runBenchmark().catch((err) => {
  console.error('BENCHMARK FAILED:', err);
  process.exit(1);
});
