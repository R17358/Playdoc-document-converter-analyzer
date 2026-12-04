import Redis from 'ioredis';
import { env } from './env.js';

// Redis is OPTIONAL. Without REDIS_URL the job queue is stored in MongoDB instead (see services/jobQueue.js).
// BullMQ requires maxRetriesPerRequest: null on its connections.
export const redis = env.REDIS_URL ? new Redis(env.REDIS_URL, { maxRetriesPerRequest: null }) : null;
export const redisReady = () => (redis ? redis.status === 'ready' : true);
