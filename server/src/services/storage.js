import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { env } from '../config/env.js';

const ROOT = path.resolve(env.UPLOAD_DIR);
const INCOMING = path.join(ROOT, '.incoming');
const KEY_RE = /^[a-f0-9]{32}$/;

/**
 * Local-disk storage on a volume shared with the processing service.
 * Objects are addressed by random 32-hex keys only, so paths can never be influenced by users.
 * (An S3/R2 driver can implement this same interface; see docs/ARCHITECTURE.md.)
 */
export const storage = {
  root: ROOT,
  incomingDir: INCOMING,
  newKey: () => crypto.randomBytes(16).toString('hex'),
  async init() {
    await fsp.mkdir(INCOMING, { recursive: true });
  },
  pathFor(key) {
    if (!KEY_RE.test(key)) throw new Error('Invalid storage key');
    return path.join(ROOT, key);
  },
  async adopt(tempPath, key) {
    await fsp.rename(tempPath, this.pathFor(key));
  },
  createReadStream(key) {
    return fs.createReadStream(this.pathFor(key));
  },
  async remove(key) {
    try { await fsp.unlink(this.pathFor(key)); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  },
};
