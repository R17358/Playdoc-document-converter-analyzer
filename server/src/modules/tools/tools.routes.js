import { Router } from 'express';
import { z } from 'zod';
import { CATEGORIES, TOOLS, TOOLS_BY_ID, publicTool } from './registry.js';
import { ok, accepted } from '../../utils/apiResponse.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { heavyLimiter } from '../../middleware/rateLimit.js';
import { createJob } from '../jobs/jobs.service.js';

const router = Router();

router.get('/', (_req, res) => ok(res, { tools: TOOLS.map(publicTool) }));
router.get('/categories', (_req, res) => {
  ok(res, {
    categories: CATEGORIES.map((c) => ({
      ...c,
      available: TOOLS.filter((t) => t.category === c.id && t.status === 'available').length,
      total: TOOLS.filter((t) => t.category === c.id).length,
    })),
  });
});

const runBody = z.object({
  fileIds: z.array(z.string().regex(/^[a-f0-9]{24}$/, 'Invalid file id')).max(50).default([]),
  options: z.record(z.unknown()).default({}),
});

// POST /api/tools/:category/:slug   e.g. /api/tools/pdf/merge
router.post('/:category/:slug', heavyLimiter, asyncHandler(async (req, res) => {
  const tool = TOOLS_BY_ID.get(`${req.params.category}-${req.params.slug}`);
  if (!tool) throw ApiError.notFound('Unknown tool');
  if (tool.status !== 'available') throw ApiError.notImplemented(`${tool.name} is coming soon.`);

  const body = runBody.parse(req.body ?? {});
  if (body.fileIds.length < tool.min) {
    throw ApiError.invalid(tool.min === 1 ? 'Please add a file first.' : `${tool.name} needs at least ${tool.min} files.`);
  }
  if (body.fileIds.length > tool.max) throw ApiError.invalid(`${tool.name} accepts at most ${tool.max} file${tool.max === 1 ? '' : 's'}.`);
  if (new Set(body.fileIds).size !== body.fileIds.length) throw ApiError.invalid('The same file was added twice.');

  const options = tool.schema.parse(body.options); // unknown keys dropped, types coerced
  const job = await createJob({ sid: req.sid, tool, fileIds: body.fileIds, options });
  accepted(res, { jobId: String(job._id), status: job.status });
}));

export default router;
