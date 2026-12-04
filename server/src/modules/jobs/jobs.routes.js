import { Router } from 'express';
import { ok } from '../../utils/apiResponse.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { File } from '../files/file.model.js';
import { storage } from '../../services/storage.js';
import { contentDisposition } from '../../utils/filename.js';
import { getOwnedJob, presentJob, cancelOrDelete } from './jobs.service.js';

const router = Router();

router.get('/:id', asyncHandler(async (req, res) => {
  const job = await getOwnedJob(req.sid, req.params.id);
  ok(res, await presentJob(job));
}));

// Streams the primary result file.
router.get('/:id/result', asyncHandler(async (req, res) => {
  const job = await getOwnedJob(req.sid, req.params.id);
  if (job.status !== 'completed') throw ApiError.conflict(`Job is ${job.status}`);
  const f = job.outputFileIds.length ? await File.findById(job.outputFileIds[0]) : null;
  if (!f) throw ApiError.notFound('This job produced no downloadable file');
  res.set({
    'Content-Type': f.mime || 'application/octet-stream',
    'Content-Disposition': contentDisposition(f.name),
    'Content-Length': String(f.size),
    'Cache-Control': 'private, no-store',
    'Content-Security-Policy': "default-src 'none'; sandbox",
  });
  const stream = storage.createReadStream(f.storageKey);
  stream.on('error', () => res.destroy());
  stream.pipe(res);
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  await cancelOrDelete(await getOwnedJob(req.sid, req.params.id));
  ok(res, null, 'Deleted');
}));

export default router;
