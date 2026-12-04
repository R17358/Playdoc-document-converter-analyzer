import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

const handler = (_req, _res, next) => next(ApiError.tooMany('Too many requests. Please slow down.'));
export const apiLimiter = rateLimit({ windowMs: 60_000, limit: env.RATE_LIMIT_PER_MIN, standardHeaders: true, legacyHeaders: false, handler });
export const heavyLimiter = rateLimit({ windowMs: 60_000, limit: env.RATE_LIMIT_HEAVY_PER_MIN, standardHeaders: true, legacyHeaders: false, handler });
