import { logger } from '../config/logger.js';
import { Monitor } from '../models/Monitor.js';
import { runSingleMonitorCheck } from './checker.js';

const DEFAULT_TICK_MS = 5000;
const DEFAULT_CONCURRENCY = 5;
const DEFAULT_LOCK_LEASE_MS = 45000;

export async function claimDueMonitor(now = new Date(), lockLeaseMs = DEFAULT_LOCK_LEASE_MS) {
  const leaseUntil = new Date(now.getTime() + lockLeaseMs);
  return Monitor.findOneAndUpdate(
    {
      status: 'active',
      nextCheckAt: { $lte: now },
      $or: [{ lockedUntil: null }, { lockedUntil: { $lte: now } }],
    },
    {
      $set: { lockedUntil: leaseUntil },
    },
    {
      sort: { nextCheckAt: 1 },
      returnDocument: 'after',
    }
  ).lean();
}

export async function releaseMonitorLock(monitorId, nextCheckAt) {
  const update = { lockedUntil: null };
  if (nextCheckAt) {
    update.nextCheckAt = nextCheckAt;
  }
  await Monitor.updateOne({ _id: monitorId }, { $set: update });
}

export function createScheduler({
  tickMs = DEFAULT_TICK_MS,
  concurrency = DEFAULT_CONCURRENCY,
  lockLeaseMs = DEFAULT_LOCK_LEASE_MS,
  checkRunner = runSingleMonitorCheck,
} = {}) {
  let timer = null;
  let running = false;
  let tickInFlight = false;
  const activeJobs = new Set();

  async function processMonitor(monitor) {
    try {
      await checkRunner(monitor, { manual: false });
    } catch (err) {
      logger.error(
        { monitorId: String(monitor._id), err: err?.message },
        'Monitor check failed unexpectedly'
      );
      try {
        const fallbackNext = new Date(Date.now() + (monitor.intervalSec || 60) * 1000);
        await releaseMonitorLock(monitor._id, fallbackNext);
      } catch (releaseErr) {
        logger.error(
          { monitorId: String(monitor._id), err: releaseErr?.message },
          'Failed to release monitor lock after check error'
        );
      }
    }
  }

  async function runTick() {
    if (!running || tickInFlight) return;
    tickInFlight = true;

    try {
      const now = new Date();
      const batch = [];
      for (let i = 0; i < concurrency; i += 1) {
        if (!running) break;
        const claimed = await claimDueMonitor(now, lockLeaseMs);
        if (!claimed) break;
        const job = processMonitor(claimed).finally(() => {
          activeJobs.delete(job);
        });
        activeJobs.add(job);
        batch.push(job);
      }

      if (batch.length > 0) {
        await Promise.allSettled(batch);
      }
    } catch (err) {
      logger.error({ err: err?.message }, 'Scheduler tick error');
    } finally {
      tickInFlight = false;
      if (running) {
        timer = setTimeout(runTick, tickMs);
        timer.unref?.();
      }
    }
  }

  function start() {
    if (running) return;
    running = true;
    logger.info({ tickMs, concurrency }, 'Background monitor scheduler started');
    timer = setTimeout(runTick, tickMs);
    timer.unref?.();
  }

  async function stop({ timeoutMs = 10000 } = {}) {
    running = false;
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }

    if (activeJobs.size > 0) {
      logger.info({ activeCount: activeJobs.size }, 'Waiting for active monitor checks to finish');
      const allActive = Promise.allSettled(Array.from(activeJobs));
      await Promise.race([
        allActive,
        new Promise((resolve) => setTimeout(resolve, timeoutMs)),
      ]);
    }
    logger.info('Background monitor scheduler stopped');
  }

  return {
    start,
    stop,
    runTick,
    isRunning: () => running,
    activeCount: () => activeJobs.size,
  };
}
