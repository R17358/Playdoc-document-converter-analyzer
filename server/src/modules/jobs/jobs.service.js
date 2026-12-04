import mongoose from 'mongoose';
import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';
import { File } from '../files/file.model.js';
import { Job } from './job.model.js';
import { TOOLS_BY_ID } from '../tools/registry.js';
import { enqueue, removeQueued } from '../../services/jobQueue.js';
import { storage } from '../../services/storage.js';
import { publicFile } from '../files/files.routes.js';

export async function createJob({ sid, tool, fileIds, options }) {
  const active = await Job.countDocuments({ sid, status: { $in: ['queued', 'active'] } });
  if (active >= env.MAX_ACTIVE_JOBS_PER_SESSION) {
    throw ApiError.tooMany(`You already have ${active} jobs running. Please wait for them to finish.`);
  }
  const files = await File.find({ _id: { $in: fileIds }, sid, role: 'input' });
  const byId = new Map(files.map((f) => [String(f._id), f]));
  const ordered = fileIds.map((id) => byId.get(id));
  if (ordered.some((f) => !f)) throw ApiError.badRequest('One or more files were not found. They may have expired. Please upload again.');
  for (const f of ordered) {
    if (!tool.kinds.includes(f.kind)) {
      throw ApiError.unsupported(`"${f.name}" is a ${f.kind} file. ${tool.name} accepts: ${tool.inputFormats.join(', ')}.`);
    }
  }
  const job = await Job.create({
    sid, toolId: tool.id, queue: tool.queue, inputFileIds: ordered.map((f) => f._id), options,
    expiresAt: new Date(Date.now() + env.FILE_RETENTION_MINUTES * 60_000),
  });
  await enqueue(job, tool);
  return job;
}

export async function getOwnedJob(sid, id) {
  if (!mongoose.isValidObjectId(id)) throw ApiError.notFound('Job not found');
  const job = await Job.findOne({ _id: id, sid });
  if (!job) throw ApiError.notFound('Job not found');
  return job;
}

export async function presentJob(job) {
  const [inputs, outputs] = await Promise.all([
    File.find({ _id: { $in: job.inputFileIds } }),
    File.find({ _id: { $in: job.outputFileIds } }),
  ]);
  const tool = TOOLS_BY_ID.get(job.toolId);
  const sum = (arr) => arr.reduce((n, f) => n + f.size, 0);
  return {
    id: String(job._id), toolId: job.toolId, toolName: tool?.name, status: job.status,
    progress: job.progress, error: job.error?.message ? { code: job.error.code, message: job.error.message } : null,
    meta: job.meta ?? null, attempts: job.attempts,
    inputs: inputs.map(publicFile), outputs: outputs.map(publicFile),
    inputBytes: sum(inputs), outputBytes: sum(outputs),
    createdAt: job.createdAt, startedAt: job.startedAt, finishedAt: job.finishedAt, expiresAt: job.expiresAt,
  };
}

/** Cancel a queued job, or delete a finished one together with all its files. */
export async function cancelOrDelete(job) {
  if (job.status === 'active') throw ApiError.conflict('This job is running and cannot be cancelled. It will finish shortly.');
  if (job.status === 'queued') {
    await removeQueued(job, TOOLS_BY_ID.get(job.toolId));
    await Job.updateOne({ _id: job._id, status: 'queued' }, { status: 'cancelled', finishedAt: new Date() });
  }
  const files = await File.find({ _id: { $in: [...job.inputFileIds, ...job.outputFileIds] } });
  await Promise.all(files.map((f) => storage.remove(f.storageKey)));
  await File.deleteMany({ _id: { $in: files.map((f) => f._id) } });
  await Job.deleteOne({ _id: job._id });
}
