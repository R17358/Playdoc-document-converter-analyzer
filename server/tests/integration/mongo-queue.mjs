// Tests the MongoDB-backed job queue (REDIS_URL empty) against a real MongoDB.
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

process.env.REDIS_URL = '';
const { env } = await import('../../src/config/env.js');
const { Job } = await import('../../src/modules/jobs/job.model.js');
const { startWorkers, queueMode } = await import('../../src/services/jobQueue.js');
assert.equal(queueMode, 'mongo');

await mongoose.connect(env.MONGO_URI);
const log = { info() {}, warn() {}, error: (...a) => console.log('   logger.error', a[0]?.err?.message ?? a) };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mk = (extra = {}) => Job.create({ sid: 'qtest', toolId: 'qtest', queue: 'light', status: 'queued', expiresAt: new Date(Date.now() + 3600_000), ...extra });
const until = async (fn, ms = 15000) => { const t0 = Date.now(); while (!(await fn())) { if (Date.now() - t0 > ms) throw new Error('timed out waiting'); await sleep(100); } };
let passed = 0, failed = 0;
async function step(name, fn) {
  await Job.deleteMany({ sid: 'qtest' });
  try { await fn(); passed++; console.log('  ok  ', name); } catch (e) { failed++; console.log('  FAIL', name, '\n       ', e.message.split('\n')[0]); }
}
/** A fake job processor that records what happened. */
function recorder(work = 20) {
  const r = { seen: new Map(), active: 0, maxActive: 0, order: [] };
  r.fn = async ({ jobId }) => {
    r.seen.set(jobId, (r.seen.get(jobId) ?? 0) + 1); r.order.push(jobId);
    r.active++; r.maxActive = Math.max(r.maxActive, r.active);
    await sleep(typeof work === 'function' ? await work(jobId) : work);
    r.active--;
    await Job.updateOne({ _id: jobId }, { status: 'completed' });
  };
  return r;
}
const done = (n) => async () => (await Job.countDocuments({ sid: 'qtest', status: 'completed' })) === n;

console.log('MongoDB queue');
await step('two competing workers process every job exactly once', async () => {
  const a = recorder(), b = recorder();
  for (let i = 0; i < 40; i++) await mk();
  const A = startWorkers(a.fn, log), B = startWorkers(b.fn, log);
  await until(done(40));
  await A.close(); await B.close();
  const all = new Map([...a.seen, ...b.seen].map(([k]) => [k, (a.seen.get(k) ?? 0) + (b.seen.get(k) ?? 0)]));
  assert.equal(all.size, 40);
  assert.ok([...all.values()].every((n) => n === 1), 'a job ran more than once');
  assert.ok(a.seen.size > 0 && b.seen.size > 0, 'work was not shared');
  assert.ok(a.maxActive <= env.WORKER_CONCURRENCY_LIGHT && b.maxActive <= env.WORKER_CONCURRENCY_LIGHT, `concurrency exceeded: ${a.maxActive}/${b.maxActive}`);
});

await step('heavy lane is limited and does not block the light lane', async () => {
  const slow = new Set(), rec = recorder(async (id) => (slow.has(id) ? 1500 : 10));
  for (let i = 0; i < 5; i++) slow.add(String((await mk({ queue: 'heavy' }))._id));
  const t0 = Date.now();
  const W = startWorkers(rec.fn, log);
  await sleep(300);
  for (let i = 0; i < 3; i++) await mk({ queue: 'light' });
  await until(async () => (await Job.countDocuments({ sid: 'qtest', queue: 'light', status: 'completed' })) === 3, 5000);
  assert.ok(Date.now() - t0 < 1400, 'light jobs waited behind heavy ones');
  await until(done(8), 15000);
  await W.close();
});

await step('retry back-off (notBefore) is respected', async () => {
  const rec = recorder();
  const j = await mk({ notBefore: new Date(Date.now() + 1500) });
  const W = startWorkers(rec.fn, log);
  await sleep(900);
  assert.equal(rec.seen.size, 0, 'ran before notBefore');
  await until(done(1), 5000);
  await W.close();
  assert.ok(j);
});

await step('cancelled jobs are never claimed', async () => {
  const rec = recorder();
  await mk({ status: 'cancelled' });
  const W = startWorkers(rec.fn, log);
  await sleep(1500);
  await W.close();
  assert.equal(rec.seen.size, 0);
});

await step('jobs claimed by a dead worker are put back and finished', async () => {
  const rec = recorder();
  const j = await mk({ status: 'active', claimedAt: new Date(Date.now() - 3 * 3600_000) });
  const W = startWorkers(rec.fn, log);
  await until(done(1), 8000);
  await W.close();
  assert.equal(rec.seen.get(String(j._id)), 1);
});

await step('a freshly claimed job (worker still busy) is NOT stolen', async () => {
  const rec = recorder();
  await mk({ status: 'active', claimedAt: new Date() });
  const W = startWorkers(rec.fn, log);
  await sleep(1500);
  await W.close();
  assert.equal(rec.seen.size, 0);
});

await Job.deleteMany({ sid: 'qtest' });
await mongoose.disconnect();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
