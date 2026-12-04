import fsp from 'node:fs/promises';
import path from 'node:path';
import { File } from '../modules/files/file.model.js';
import { Job } from '../modules/jobs/job.model.js';
import { storage } from './storage.js';

/** Retention sweeper: deletes expired files from disk, then their records. */
export async function sweepExpired(logger) {
  const now = new Date();
  let removed = 0;
  for (;;) {
    const batch = await File.find({ expiresAt: { $lt: now } }).limit(200);
    if (!batch.length) break;
    await Promise.all(batch.map((f) => storage.remove(f.storageKey)));
    await File.deleteMany({ _id: { $in: batch.map((f) => f._id) } });
    removed += batch.length;
  }
  const jobs = await Job.deleteMany({ expiresAt: { $lt: now }, status: { $in: ['completed', 'failed', 'cancelled'] } });

  // abandoned partial uploads / temp files older than 30 minutes
  let tmp = 0;
  for (const dir of [storage.incomingDir, storage.root]) {
    for (const name of await fsp.readdir(dir).catch(() => [])) {
      const isTemp = dir === storage.incomingDir || name.endsWith('.tmp');
      if (!isTemp) continue;
      const p = path.join(dir, name);
      const st = await fsp.stat(p).catch(() => null);
      if (st?.isFile() && Date.now() - st.mtimeMs > 30 * 60_000) { await fsp.unlink(p).catch(() => {}); tmp++; }
    }
  }
  if (removed || jobs.deletedCount || tmp) logger.info({ files: removed, jobs: jobs.deletedCount, tmp }, 'retention sweep');
}
