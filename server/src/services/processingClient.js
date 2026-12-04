import axios from 'axios';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

const client = axios.create({
  baseURL: env.PROCESSING_URL,
  timeout: 10_000,
  headers: { 'X-Service-Key': env.PROCESSING_SERVICE_KEY },
});

export class ProcessingError extends Error {
  constructor(message, { retryable, code = 'PROCESSING_FAILED' }) {
    super(message);
    this.retryable = retryable;
    this.code = code;
  }
}

export const processingClient = {
  async health() {
    try {
      return (await client.get('/health')).data;
    } catch {
      throw ApiError.upstream();
    }
  },

  /** Run one tool. 4xx from Python = the user's input is the problem (never retried). */
  async run(payload, { timeoutMs = 120_000 } = {}) {
    try {
      const { data } = await client.post('/process', payload, { timeout: timeoutMs });
      return data;
    } catch (err) {
      const status = err.response?.status;
      const detail = err.response?.data?.detail;
      if (status && status >= 400 && status < 500 && typeof detail === 'string') {
        throw new ProcessingError(detail, { retryable: false, code: 'INVALID_INPUT' });
      }
      if (status === 504 || status === 503) {
        throw new ProcessingError(typeof detail === 'string' ? detail : 'The server is busy. Try again.', { retryable: true });
      }
      throw new ProcessingError('Processing failed. Please try again.', { retryable: true });
    }
  },
};
