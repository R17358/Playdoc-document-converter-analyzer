import { env } from './config/env.js';
import { connectMongo } from './config/db.js';
import { redis } from './config/redis.js';
import { JOB_ATTEMPTS, queueMode, startWorkers, heartbeat } from './services/jobQueue.js';
import { storage } from './services/storage.js';
import { processingClient } from './services/processingClient.js';
import { sweepExpired } from './services/cleanup.js';
import { Job } from './modules/jobs/job.model.js';
import { File } from './modules/files/file.model.js';
import { TOOLS_BY_ID } from './modules/tools/registry.js';
import pino from 'pino';

const logger = pino({ level: 'info' });

async function processJob({ jobId }) {
  const job = await Job.findById(jobId);
  if (!job || job.status === 'cancelled') return;
  const tool = TOOLS_BY_ID.get(job.toolId);
  if (!tool) { // should never happen via the API; never leave a job stuck
    await Job.updateOne({ _id: job._id }, { status: 'failed', finishedAt: new Date(), error: { code: 'UNKNOWN_TOOL', message: 'This tool is no longer available.' } });
    return;
  }
  const started = await Job.findOneAndUpdate({ _id: job._id }, { status: 'active', startedAt: new Date(), $inc: { attempts: 1 } }, { new: true });
  const attempt = started.attempts; // 1 = first try

  try {
    const inputs = await File.find({ _id: { $in: job.inputFileIds } });
    const byId = new Map(inputs.map((f) => [String(f._id), f]));
    const ordered = job.inputFileIds.map((id) => byId.get(String(id)));
    if (ordered.some((f) => !f)) throw Object.assign(new Error('An input file has expired. Please upload it again.'), { retryable: false, code: 'EXPIRED' });

    const timeoutMs = tool.queue === 'heavy' ? env.JOB_TIMEOUT_HEAVY_MS : env.JOB_TIMEOUT_LIGHT_MS;
    const result = await processingClient.run(
      { tool: job.toolId, inputs: ordered.map((f) => ({ key: f.storageKey, name: f.name, ext: f.ext })), options: job.options },
      { timeoutMs },
    );

    const expiresAt = new Date(Date.now() + env.FILE_RETENTION_MINUTES * 60_000);
    const outputs = [];
    for (const o of result.outputs) {
      outputs.push(await File.create({
        sid: job.sid, name: o.filename, storageKey: o.key, role: 'output', mime: o.mime, size: o.size, jobId: job._id, expiresAt,
      }));
    }
    await Job.updateOne({ _id: job._id }, {
      status: 'completed', outputFileIds: outputs.map((f) => f._id), meta: result.meta, finishedAt: new Date(), expiresAt, $unset: { error: 1 },
    });
  } catch (err) {
    const final = err.retryable === false || attempt >= JOB_ATTEMPTS;
    if (!final) {
      const backoff = 2000 * 2 ** (attempt - 1);
      await Job.updateOne({ _id: job._id }, { status: 'queued', notBefore: new Date(Date.now() + backoff) });
      if (queueMode === 'redis') throw err; // BullMQ re-delivers after its own back-off
      return;                                // MongoDB queue: the poller picks it up after notBefore
    }
    logger.warn({ jobId: String(job._id), tool: job.toolId, msg: err.message }, 'job failed');
    await Job.updateOne({ _id: job._id }, {
      status: 'failed', finishedAt: new Date(),
      error: { code: err.code || 'PROCESSING_FAILED', message: err.retryable === undefined ? 'Processing failed. Please try again.' : err.message },
    });
  }
}

async function main() {
  await storage.init();
  await connectMongo(logger);
  const consumer = startWorkers(processJob, logger);

  const beat = () => heartbeat.beat().catch(() => {});
  beat();
  const timers = [
    setInterval(beat, 5000),
    setInterval(() => sweepExpired(logger).catch((e) => logger.error({ err: e }, 'sweep failed')), 60_000),
  ];
  sweepExpired(logger).catch(() => {});
  logger.info(`Worker started (queue: ${queueMode === 'redis' ? 'Redis/BullMQ' : 'MongoDB, no Redis needed'})`);

  const shutdown = async () => {
    timers.forEach(clearInterval);
    await consumer.close();
    await redis?.quit();
    process.exit(0);
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((err) => { logger.error({ err }, 'Worker fatal error'); process.exit(1); });
