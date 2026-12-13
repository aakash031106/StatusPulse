import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import pinoHttp from 'pino-http';
import { getEnv } from './config/env.js';
import { logger } from './config/logger.js';
import { errorHandler } from './middleware/errorHandler.js';
import { jsonOnly } from './middleware/jsonOnly.js';
import { notFoundHandler } from './middleware/notFound.js';
import { originCheck } from './middleware/originCheck.js';
import authRoutes from './routes/auth.js';
import channelRoutes from './routes/channels.js';
import demoRoutes from './routes/demo.js';
import healthRoutes from './routes/health.js';
import incidentRoutes from './routes/incidents.js';
import monitorActionRoutes from './routes/monitorActions.js';
import monitorRoutes from './routes/monitors.js';
import overviewRoutes from './routes/overview.js';
import publicRoutes from './routes/public.js';
import workspaceRoutes from './routes/workspace.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDistPath = path.resolve(__dirname, '..', '..', '..', 'client', 'dist');

export function createApp() {
  const env = getEnv();
  const app = express();

  app.set('trust proxy', env.TRUST_PROXY);
  app.disable('x-powered-by');

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
          fontSrc: ["'self'", 'data:'],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
    })
  );

  app.use(
    pinoHttp({
      logger,
      genReqId: () => crypto.randomUUID(),
      autoLogging: !env.IS_TEST,
    })
  );

  app.use(cookieParser());
  app.use(originCheck);
  app.use(jsonOnly);
  app.use(express.json({ limit: '100kb' }));

  app.use('/api/health', healthRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/workspace', workspaceRoutes);
  app.use('/api/monitors', monitorRoutes);
  app.use('/api/monitors', monitorActionRoutes);
  app.use('/api/incidents', incidentRoutes);
  app.use('/api/overview', overviewRoutes);
  app.use('/api/channels', channelRoutes);
  app.use('/api/public', publicRoutes);

  if (env.ENABLE_DEMO_ENDPOINTS) {
    app.use('/api/demo', demoRoutes);
  }

  app.use('/api', notFoundHandler);

  const indexHtmlPath = path.join(clientDistPath, 'index.html');
  if (!env.IS_TEST && fs.existsSync(indexHtmlPath)) {
    app.use(express.static(clientDistPath));
    app.get('*', (_req, res) => {
      res.sendFile(indexHtmlPath);
    });
  } else {
    app.use(notFoundHandler);
  }

  app.use(errorHandler);

  return app;
}
