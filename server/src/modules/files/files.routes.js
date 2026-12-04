import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import multer from 'multer';
import { Router } from 'express';
import { env } from '../../config/env.js';
import { storage } from '../../services/storage.js';
import { detectFile } from '../../utils/fileType.js';
import { sanitizeFilename, fixMulterName, contentDisposition } from '../../utils/filename.js';
import { ApiError } from '../../utils/ApiError.js';
import { ok } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { heavyLimiter } from '../../middleware/rateLimit.js';
import { File } from './file.model.js';
import { Job } from '../jobs/job.model.js';

const router = Router();

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, storage.incomingDir),
    filename: (_req, _file, cb) => cb(null, crypto.randomBytes(16).toString('hex')),
  }),
  limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024, files: env.MAX_FILES_PER_REQUEST },
});

export const publicFile = (f) => ({
  id: String(f._id), name: f.name, size: f.size, kind: f.kind, ext: f.ext, mime: f.mime,
  downloadUrl: `/api/files/${f._id}/download`,
  ...(f.role === 'output' && /^image\/(png|jpeg|webp|gif|svg\+xml)$/.test(f.mime || '')
    ? { previewUrl: `/api/files/${f._id}/download?inline=1` } : {}),
});

const discard = (files) => Promise.all((files || []).map((f) => fsp.unlink(f.path).catch(() => {})));

// POST /api/files/upload  (multipart field "files")
router.post('/upload', heavyLimiter, upload.array('files', env.MAX_FILES_PER_REQUEST), asyncHandler(async (req, res) => {
  const files = req.files || [];
  if (!files.length) throw ApiError.badRequest('No files were uploaded');
  const accepted = [];
  try {
    for (const f of files) {
      const name = sanitizeFilename(fixMulterName(f.originalname));
      const det = await detectFile(f.path, name); // by CONTENT, not by name/Content-Type
      if (!det) {
        throw ApiError.unsupported(`"${name}" is not a supported file type, or its contents do not match its extension.`);
      }
      accepted.push({ f, name, det });
    }
  } catch (e) {
    await discard(files);
    throw e;
  }
  const expiresAt = new Date(Date.now() + env.FILE_RETENTION_MINUTES * 60_000);
  const docs = [];
  for (const { f, name, det } of accepted) {
    const key = storage.newKey();
    await storage.adopt(f.path, key);
    docs.push(await File.create({
      sid: req.sid, name, storageKey: key, role: 'input', kind: det.kind, ext: det.ext, mime: det.mime, size: f.size, expiresAt,
    }));
  }
  ok(res, { files: docs.map(publicFile), retentionMinutes: env.FILE_RETENTION_MINUTES }, 'Uploaded', 201);
}));

async function ownedFile(req) {
  if (!mongoose.isValidObjectId(req.params.id)) throw ApiError.notFound('File not found');
  const f = await File.findOne({ _id: req.params.id, sid: req.sid });
  if (!f) throw ApiError.notFound('File not found');
  return f;
}

// GET /api/files/:id/download[?inline=1]
router.get('/:id/download', asyncHandler(async (req, res) => {
  const f = await ownedFile(req);
  const inlineOk = req.query.inline === '1' && /^image\/(png|jpeg|webp|gif|svg\+xml)$/.test(f.mime || '');
  res.set({
    'Content-Type': f.mime || 'application/octet-stream',
    'Content-Disposition': contentDisposition(f.name, inlineOk),
    'Content-Length': String(f.size),
    'Cache-Control': 'private, no-store',
    // SVG can carry script: forbid everything when served from our origin.
    'Content-Security-Policy': "default-src 'none'; img-src data:; style-src 'unsafe-inline'; sandbox",
  });
  const stream = storage.createReadStream(f.storageKey);
  stream.on('error', () => { if (!res.headersSent) res.status(410).json({ success: false, error: { code: 'EXPIRED', message: 'This file has expired' } }); else res.destroy(); });
  stream.pipe(res);
}));

// DELETE /api/files/:id  (only inputs that are not in use)
router.delete('/:id', asyncHandler(async (req, res) => {
  const f = await ownedFile(req);
  const busy = await Job.exists({ inputFileIds: f._id, status: { $in: ['queued', 'active'] } });
  if (busy) throw ApiError.conflict('This file is being processed. Cancel the job first.');
  await storage.remove(f.storageKey);
  await File.deleteOne({ _id: f._id });
  ok(res, null, 'Deleted');
}));

export default router;
