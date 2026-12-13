import { createApp } from './app.js';
import { connectDb, disconnectDb } from './config/db.js';
import { getEnv } from './config/env.js';
import { logger } from './config/logger.js';
import { runDailyRollup } from './jobs/rollup.js';
import { createScheduler } from './jobs/scheduler.js';

const ROLLUP_INTERVAL_MS = 6 * 60 * 60 * 1000;

async function startServer() {
  const env = getEnv();
  await connectDb(env.MONGODB_URI);

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info(
      { port: env.PORT, nodeEnv: env.NODE_ENV, publicBaseUrl: env.PUBLIC_BASE_URL },
      'StatusPulse server listening'
    );
  });

  const scheduler = createScheduler();
  scheduler.start();

  let rollupTimer = null;
  let shuttingDown = false;

  async function scheduleRollupLoop() {
    if (shuttingDown) return;
    try {
      await runDailyRollup({ daysBack: 2 });
    } catch (err) {
      logger.error({ err: err?.message }, 'Periodic daily rollup failed');
    } finally {
      if (!shuttingDown) {
        rollupTimer = setTimeout(scheduleRollupLoop, ROLLUP_INTERVAL_MS);
        rollupTimer.unref?.();
      }
    }
  }

  rollupTimer = setTimeout(scheduleRollupLoop, 60 * 1000);
  rollupTimer.unref?.();

  async function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'Graceful shutdown initiated');

    if (rollupTimer) {
      clearTimeout(rollupTimer);
      rollupTimer = null;
    }

    await scheduler.stop({ timeoutMs: 10000 });

    await new Promise((resolve) => {
      server.close((err) => {
        if (err) {
          logger.error({ err: err.message }, 'Error closing HTTP server');
        }
        resolve();
      });
    });

    await disconnectDb();
    logger.info('StatusPulse server shutdown complete');
    process.exit(0);
  }

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer().catch((err) => {
  logger.fatal({ err: err?.message }, 'Failed to start StatusPulse server');
  process.exit(1);
});
