import { Worker } from 'bullmq';
import { env } from '../config/env.js';
import { redis } from '../config/redis.js';
import { queues, JOB_ATTEMPTS } from '../config/queues.js';
import { Job } from '../modules/jobs/job.model.js';
import { Heartbeat } from '../modules/jobs/heartbeat.model.js';

/**
 * One interface, two back-ends:
 *   redis  (REDIS_URL set)   -> BullMQ: best for several workers / heavy traffic
 *   mongo  (REDIS_URL empty) -> the queued Job document in MongoDB IS the queue entry; workers claim jobs atomically
 */
export const queueMode = redis ? 'redis' : 'mongo';
export { JOB_ATTEMPTS };

export async function enqueue(job, tool) {
  if (!redis) return; // already queued: status "queued" + queue lane were saved with the job
  await queues[tool.queue].add('run', { jobId: String(job._id) }, {
    jobId: String(job._id), attempts: JOB_ATTEMPTS, backoff: { type: 'exponential', delay: 2000 },
    removeOnComplete: true, removeOnFail: 200,
  });
}

export async function removeQueued(job, tool) {
  if (!redis) return; // the caller marks the job cancelled; workers only claim status "queued"
  const bj = await queues[tool.queue].getJob(String(job._id));
  if (bj) await bj.remove().catch(() => {});
}

/** Starts consuming jobs. `processJob({ jobId })` does the work. Returns { close }. */
export function startWorkers(processJob, logger) {
  const lanes = { light: env.WORKER_CONCURRENCY_LIGHT, heavy: env.WORKER_CONCURRENCY_HEAVY };

  if (redis) {
    const workers = Object.entries(lanes).map(([name, concurrency]) =>
      new Worker(name, (bull) => processJob(bull.data), { connection: redis, concurrency }));
    workers.forEach((w) => w.on('error', (e) => logger.error({ err: e }, 'worker error')));
    return { close: () => Promise.all(workers.map((w) => w.close())) };
  }

  // ---- MongoDB-backed queue ----
  const inflight = { light: 0, heavy: 0 };
  let stopped = false;
  let ticking = false;

  const tick = async () => {
    if (ticking || stopped) return;
    ticking = true;
    try {
      for (const [lane, max] of Object.entries(lanes)) {
        while (!stopped && inflight[lane] < max) {
          const now = new Date();
          const doc = await Job.findOneAndUpdate(
            { status: 'queued', queue: lane, $or: [{ notBefore: null }, { notBefore: { $lte: now } }] },
            { status: 'active', claimedAt: now },        // atomic claim: no two workers get the same job
            { sort: { createdAt: 1 }, new: true },
          );
          if (!doc) break;
          inflight[lane] += 1;
          processJob({ jobId: String(doc._id) })
            .catch((e) => logger.error({ err: e }, 'job crashed'))
            .finally(() => { inflight[lane] -= 1; });
        }
      }
    } finally { ticking = false; }
  };

  // Jobs claimed by a worker that died are put back in the queue.
  const recover = async () => {
    const cutoff = new Date(Date.now() - env.JOB_TIMEOUT_HEAVY_MS - 60_000);
    const r = await Job.updateMany({ status: 'active', claimedAt: { $lt: cutoff } }, { status: 'queued' });
    if (r.modifiedCount) logger.warn({ count: r.modifiedCount }, 'requeued stale jobs');
  };

  const timers = [
    setInterval(() => tick().catch((e) => logger.error({ err: e }, 'queue poll failed')), 500),
    setInterval(() => recover().catch(() => {}), 60_000),
  ];
  recover().catch(() => {});
  return {
    async close() {
      stopped = true;
      timers.forEach(clearInterval);
      for (let i = 0; i < 100 && (inflight.light || inflight.heavy); i++) await new Promise((r) => setTimeout(r, 100));
    },
  };
}

export const heartbeat = {
  async beat() {
    if (redis) await redis.set('worker:heartbeat', new Date().toISOString(), 'EX', 20);
    else await Heartbeat.updateOne({ _id: 'worker' }, { at: new Date() }, { upsert: true });
  },
  /** ISO time of the last heartbeat if the worker is alive, otherwise null. */
  async last() {
    if (redis) return redis.get('worker:heartbeat');
    const h = await Heartbeat.findById('worker');
    return h && Date.now() - h.at.getTime() < 20_000 ? h.at.toISOString() : null;
  },
};
