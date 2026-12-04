import { ZodError } from 'zod';
import { env, isProd } from '../config/env.js';

function normalise(err) {
  if (err instanceof ZodError) {
    const details = err.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    return { status: 422, code: 'VALIDATION_ERROR', message: details[0]?.message || 'Invalid input', details, operational: true };
  }
  if (err?.name === 'MulterError') {
    const map = {
      LIMIT_FILE_SIZE: [413, `File is too large (maximum ${env.MAX_UPLOAD_MB} MB)`],
      LIMIT_FILE_COUNT: [400, `Too many files (maximum ${env.MAX_FILES_PER_REQUEST} at once)`],
      LIMIT_UNEXPECTED_FILE: [400, 'Unexpected upload field. Use "files".'],
    };
    const [status, message] = map[err.code] ?? [400, 'Upload failed'];
    return { status, code: err.code, message, operational: true };
  }
  if (err?.type === 'entity.parse.failed') return { status: 400, code: 'BAD_JSON', message: 'Request body is not valid JSON', operational: true };
  if (err?.type === 'entity.too.large') return { status: 413, code: 'BODY_TOO_LARGE', message: 'Request body too large', operational: true };
  if (err?.isOperational) return { status: err.statusCode, code: err.code, message: err.message, details: err.details, operational: true };
  return { status: 500, code: 'INTERNAL_ERROR', message: 'Something went wrong', operational: false };
}

// Centralised error handler: never leaks stack traces or internal paths in production.
export function errorHandler(err, req, res, _next) {
  const n = normalise(err);
  req.log?.[n.status >= 500 ? 'error' : 'warn']({ err }, 'request failed');
  res.status(n.status).json({
    success: false,
    error: {
      code: n.code,
      message: n.operational || !isProd ? (n.operational ? n.message : err.message) : n.message,
      ...(n.details ? { details: n.details } : {}),
    },
  });
}
