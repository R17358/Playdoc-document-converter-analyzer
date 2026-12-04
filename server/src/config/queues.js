import { Queue } from 'bullmq';
import { redis } from './redis.js';

export const QUEUE_NAMES = ['light', 'heavy'];
// Only created when Redis is configured.
export const queues = redis ? Object.fromEntries(QUEUE_NAMES.map((n) => [n, new Queue(n, { connection: redis })])) : {};
export const JOB_ATTEMPTS = 2;
