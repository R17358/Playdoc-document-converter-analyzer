import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

// One .env for the whole project, in the project root. Real environment variables win over the file.
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
dotenv.config({ path: path.join(ROOT, '.env') });

const bool = z.enum(['true', 'false']).default('false').transform((v) => v === 'true');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(5000),
  CORS_ORIGIN: z.string().default('http://localhost:8080'),
  SITE_URL: z.string().url().default('http://localhost:8080'),
  COOKIE_SECURE: bool,
  MONGO_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/paperlane'),
  REDIS_URL: z.string().default(''), // empty = no Redis: the job queue runs inside MongoDB
  PROCESSING_URL: z.string().url().default('http://127.0.0.1:8000'),
  PROCESSING_SERVICE_KEY: z.string().min(16, 'Use a long random key (openssl rand -hex 32)'),
  UPLOAD_DIR: z.string().default('./data/uploads'),
  SERVE_CLIENT: z.enum(['true', 'false']).default('true').transform((v) => v === 'true'),
  MAX_UPLOAD_MB: z.coerce.number().positive().default(50),
  MAX_FILES_PER_REQUEST: z.coerce.number().int().positive().default(20),
  FILE_RETENTION_MINUTES: z.coerce.number().positive().default(60),
  TRUST_PROXY: z.coerce.number().int().min(0).default(1), // proxies in front of the API (nginx/Render/Cloudflare)
  RATE_LIMIT_PER_MIN: z.coerce.number().int().positive().default(300),
  RATE_LIMIT_HEAVY_PER_MIN: z.coerce.number().int().positive().default(40),
  MAX_ACTIVE_JOBS_PER_SESSION: z.coerce.number().int().positive().default(5),
  WORKER_CONCURRENCY_LIGHT: z.coerce.number().int().positive().default(4),
  WORKER_CONCURRENCY_HEAVY: z.coerce.number().int().positive().default(2),
  JOB_TIMEOUT_LIGHT_MS: z.coerce.number().default(60_000),
  JOB_TIMEOUT_HEAVY_MS: z.coerce.number().default(150_000),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  // Fail fast at startup with a readable message instead of crashing later.
  console.error('Invalid environment configuration:');
  console.error(parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
// Relative paths in .env are relative to the project root (so the API and Python agree on the folder).
env.UPLOAD_DIR = path.resolve(ROOT, env.UPLOAD_DIR);
export const isProd = env.NODE_ENV === 'production';
