import { env } from './config/env.js';
import { connectMongo } from './config/db.js';
import { redis } from './config/redis.js';
import { storage } from './services/storage.js';
import { createApp, logger } from './app.js';

async function main() {
  await storage.init();
  await connectMongo(logger);
  const app = createApp();
  const server = app.listen(env.PORT, () => logger.info(`API listening on :${env.PORT}`));

  const shutdown = (signal) => {
    logger.info(`${signal} received, shutting down`);
    server.close(async () => { await redis?.quit(); process.exit(0); });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((err) => { logger.error({ err }, 'Fatal startup error'); process.exit(1); });
