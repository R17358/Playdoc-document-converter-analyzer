import { Router } from 'express';
import { mongoReady } from '../../config/db.js';
import { redisReady } from '../../config/redis.js';
import { heartbeat, queueMode } from '../../services/jobQueue.js';
import { processingClient } from '../../services/processingClient.js';
import { ok } from '../../utils/apiResponse.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

const router = Router();

router.get('/', (_req, res) => {
  const mongo = mongoReady();
  const cache = redisReady();
  const healthy = mongo && cache;
  res.status(healthy ? 200 : 503).json({
    success: healthy, message: healthy ? 'API healthy' : 'API degraded',
    data: { mongo, queue: queueMode, redis: queueMode === 'redis' ? cache : null, uptimeSeconds: Math.round(process.uptime()) },
  });
});

router.get('/python', asyncHandler(async (_req, res) => {
  ok(res, await processingClient.health(), 'Processing service healthy');
}));

// The worker refreshes this every few seconds (Redis key or MongoDB document, depending on the queue mode).
router.get('/worker', asyncHandler(async (_req, res) => {
  const beat = await heartbeat.last();
  if (!beat) throw new ApiError(503, 'WORKER_DOWN', 'No worker heartbeat detected');
  ok(res, { lastHeartbeat: beat }, 'Worker healthy');
}));

export default router;
