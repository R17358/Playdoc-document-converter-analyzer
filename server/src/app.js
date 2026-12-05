import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import pino from 'pino';
import pinoHttp from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yaml';
import { env, isProd, ROOT } from './config/env.js';
import { session } from './middleware/session.js';
import { apiLimiter } from './middleware/rateLimit.js';
import { notFound } from './middleware/notFound.js';
import { errorHandler } from './middleware/errorHandler.js';
import healthRoutes from './modules/health/health.routes.js';
import toolsRoutes from './modules/tools/tools.routes.js';
import seoRoutes from './modules/tools/seo.routes.js';
import filesRoutes from './modules/files/files.routes.js';
import jobsRoutes from './modules/jobs/jobs.routes.js';

export const logger = pino({ level: isProd ? 'info' : 'debug', redact: ['req.headers.cookie', 'req.headers.authorization'] });

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY); // real client IPs behind Nginx (needed for rate limiting)

  app.use(helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'blob:'], connectSrc: ["'self'"], objectSrc: ["'none'"],
        baseUri: ["'self'"], formAction: ["'self'"], frameAncestors: ["'none'"],
      },
    },
  }));
  app.use(cors({ origin: env.CORS_ORIGIN.split(','), credentials: true }));
  app.use(pinoHttp({ logger, autoLogging: { ignore: (r) => r.url.startsWith('/api/health') } }));
  app.use(cookieParser());
  app.use(express.json({ limit: '100kb' })); // uploads are multipart; JSON bodies are tiny

  app.use('/api/health', healthRoutes); // before session/limits so probes stay cheap
  app.use(seoRoutes);

  // API docs (OpenAPI)
  const spec = YAML.parse(fs.readFileSync(new URL('../docs/openapi.yaml', import.meta.url), 'utf8'));
  app.use('/api/docs', helmet({ contentSecurityPolicy: false }), swaggerUi.serve, swaggerUi.setup(spec));

  app.use('/api', apiLimiter, session);
  app.use('/api/tools', toolsRoutes);
  app.use('/api/files', filesRoutes);
  app.use('/api/jobs', jobsRoutes);

  // Serve the built web app (client/dist) from the same port, if it has been built.
  const dist = path.join(ROOT, 'client', 'dist');
  if (env.SERVE_CLIENT && fs.existsSync(path.join(dist, 'index.html'))) {
    app.use('/assets', express.static(path.join(dist, 'assets'), { immutable: true, maxAge: '1y' }));
    app.use(express.static(dist, { index: false }));
    app.get(/^\/(?!api\/).*/, (_req, res) => { res.set('Cache-Control', 'no-cache'); res.sendFile(path.join(dist, 'index.html')); });
  }

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
