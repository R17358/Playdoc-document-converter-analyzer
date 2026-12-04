// End-to-end test against a RUNNING stack (API + worker + Python + Mongo + Redis).
import fs from 'node:fs';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

const { env: CFG } = await import('../../src/config/env.js'); // same single .env the app uses
const BASE = process.env.BASE || 'http://127.0.0.1:5000';
const FIX = process.env.FIX || '/tmp/pl-fixtures';
const PY = CFG.PROCESSING_URL, PYKEY = CFG.PROCESSING_SERVICE_KEY;

let passed = 0; const failures = [];
async function step(name, fn) {
  try { await fn(); passed++; console.log('  ok  ', name); }
  catch (e) { failures.push(name); console.log('  FAIL', name, '\n       ', e.message.split('\n')[0]); }
}

class Session {
  cookie = '';
  async req(path, opts = {}) {
    const r = await fetch(BASE + path, { ...opts, headers: { ...(opts.headers || {}), cookie: this.cookie }, redirect: 'manual' });
    const sc = r.headers.getSetCookie?.() ?? [];
    for (const c of sc) if (c.startsWith('pl_sid=')) this.cookie = c.split(';')[0];
    return r;
  }
  async json(path, opts) { const r = await this.req(path, opts); return { status: r.status, body: await r.json().catch(() => null), headers: r.headers }; }
  post(path, body) { return this.json(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); }
  async upload(files) {
    const fd = new FormData();
    for (const f of files) fd.append('files', new Blob([typeof f === 'string' ? fs.readFileSync(`${FIX}/${f}`) : f.data]), typeof f === 'string' ? f : f.name);
    return this.json('/api/files/upload', { method: 'POST', body: fd });
  }
  async ids(files) { const r = await this.upload(files); assert.equal(r.status, 201, JSON.stringify(r.body)); return r.body.data.files.map((f) => f.id); }
  async run(tool, fileIds, options = {}) {
    const r = await this.post(`/api/tools/${tool.replace('-', '/')}`, { fileIds, options });
    assert.equal(r.status, 202, JSON.stringify(r.body));
    return this.wait(r.body.data.jobId);
  }
  async wait(jobId, ms = 90_000) {
    const t0 = Date.now();
    for (;;) {
      const r = await this.json(`/api/jobs/${jobId}`);
      if (['completed', 'failed', 'cancelled'].includes(r.body.data.status)) return r.body.data;
      if (Date.now() - t0 > ms) throw new Error('job timed out');
      await new Promise((s) => setTimeout(s, 300));
    }
  }
  async download(url) { const r = await this.req(url); return { status: r.status, buf: Buffer.from(await r.arrayBuffer()), headers: r.headers }; }
}

const A = new Session(), B = new Session();

console.log('Health & catalogue');
await step('api, python and worker healthy', async () => {
  for (const p of ['', '/python', '/worker']) { const r = await A.json('/api/health' + p); assert.equal(r.status, 200, p + JSON.stringify(r.body)); }
});
await step('every available tool exists in the Python service', async () => {
  const cat = (await A.json('/api/tools')).body.data.tools;
  const avail = cat.filter((t) => t.status === 'available').map((t) => t.id);
  const py = await (await fetch(PY + '/tools', { headers: { 'X-Service-Key': PYKEY } })).json();
  const missing = avail.filter((id) => !py.tools.includes(id));
  assert.deepEqual(missing, []); assert.ok(avail.length >= 30);
});
await step('categories, sitemap, docs', async () => {
  const c = await A.json('/api/tools/categories'); assert.ok(c.body.data.categories.length >= 8);
  const s = await (await A.req('/sitemap.xml')).text(); assert.ok(s.includes('/tools/merge-pdf') && !s.includes('pdf-to-word'));
  assert.equal((await A.req('/api/docs/')).status, 200);
});
await step('security headers present, no x-powered-by', async () => {
  const r = await A.req('/api/health'); assert.ok(r.headers.get('x-content-type-options') === 'nosniff'); assert.equal(r.headers.get('x-powered-by'), null);
});

console.log('PDF workflow');
let mergeJob;
await step('merge two PDFs end to end', async () => {
  const ids = await A.ids(['a.pdf', 'b.pdf']);
  mergeJob = await A.run('pdf-merge', ids);
  assert.equal(mergeJob.status, 'completed', JSON.stringify(mergeJob.error));
  assert.equal(mergeJob.meta.pages, 5); assert.equal(mergeJob.outputs[0].name, 'merged.pdf');
  const d = await A.download(`/api/jobs/${mergeJob.id}/result`);
  assert.equal(d.status, 200); assert.equal(d.buf.subarray(0, 5).toString(), '%PDF-');
  assert.match(d.headers.get('content-disposition'), /attachment; filename="merged.pdf"/);
});
await step('python validation error is surfaced as a failed job with a clear message', async () => {
  const ids = await A.ids(['a.pdf']);
  const j = await A.run('pdf-extract-pages', ids, { pages: '99' });
  assert.equal(j.status, 'failed'); assert.match(j.error.message, /out of range/);
});
await step('compress image to target size', async () => {
  const ids = await A.ids(['photo.jpg']);
  const j = await A.run('image-compress', ids, { targetKB: '80' });
  assert.equal(j.status, 'completed'); assert.ok(j.outputBytes <= 80 * 1024, `got ${j.outputBytes}`); assert.ok(j.inputBytes > j.outputBytes * 5);
  assert.equal(j.meta.files[0].targetReached, true);
});

console.log('QR / barcode');
let qrPng;
await step('qr generate with no input file, then scan it back', async () => {
  const j = await A.run('qr-generate', [], { qrType: 'url', data: 'example.com/paperlane', fgColor: '#0b3d91' });
  assert.equal(j.status, 'completed', JSON.stringify(j.error));
  const d = await A.download(j.outputs[0].downloadUrl); assert.equal(d.buf.subarray(1, 4).toString(), 'PNG'); qrPng = d.buf;
  assert.ok(j.outputs[0].previewUrl);
  const ids = await A.ids([{ name: 'qr.png', data: qrPng }]);
  const s = await A.run('qr-scan', ids);
  assert.equal(s.status, 'completed'); assert.equal(s.meta.results[0].text, 'https://example.com/paperlane'); assert.equal(s.meta.results[0].type, 'url');
});
await step('barcode generate (EAN-13 check digit added) and scan', async () => {
  const j = await A.run('barcode-generate', [], { barcodeType: 'ean13', data: '590123412345' });
  assert.equal(j.meta.encoded, '5901234123457');
  const d = await A.download(j.outputs[0].downloadUrl);
  const s = await A.run('barcode-scan', await A.ids([{ name: 'b.png', data: d.buf }]));
  assert.equal(s.meta.results[0].text, '5901234123457');
});
await step('bulk QR from CSV returns a zip', async () => {
  const j = await A.run('qr-bulk', await A.ids(['ids.csv']), { column: 'id' });
  assert.equal(j.status, 'completed', JSON.stringify(j.error)); assert.equal(j.meta.generated, 3);
  const d = await A.download(j.outputs[0].downloadUrl); assert.equal(d.buf.subarray(0, 2).toString(), 'PK');
});

console.log('OCR / documents');
await step('document to PDF (txt via LibreOffice)', async () => {
  const j = await A.run('document-to-pdf', await A.ids(['note.txt']));
  assert.equal(j.status, 'completed', JSON.stringify(j.error));
  assert.equal((await A.download(j.outputs[0].downloadUrl)).buf.subarray(0, 5).toString(), '%PDF-');
});

console.log('Upload security');
await step('executable renamed .pdf is rejected (content sniffing)', async () => {
  const r = await A.upload(['fake.pdf']); assert.equal(r.status, 415); assert.equal(r.body.error.code, 'UNSUPPORTED_MEDIA_TYPE');
});
await step('text file renamed .png is rejected', async () => { assert.equal((await A.upload(['text-as.png'])).status, 415); });
await step('oversized upload is rejected with 413 (limit 50 MB)', async () => { assert.equal((await A.upload(['big.pdf'])).status, 413); });
await step('one bad file rejects the whole batch and leaves nothing behind', async () => {
  const before = fs.readdirSync(CFG.UPLOAD_DIR).length;
  const r = await A.upload(['a.pdf', 'fake.pdf']); assert.equal(r.status, 415);
  assert.equal(fs.readdirSync(CFG.UPLOAD_DIR).length, before);
  assert.equal(fs.readdirSync(CFG.UPLOAD_DIR + '/.incoming').length, 0);
});
await step('path traversal in file name is neutralised', async () => {
  const r = await A.upload([{ name: '../../etc/passwd.pdf', data: fs.readFileSync(`${FIX}/a.pdf`) }]);
  assert.equal(r.status, 201); assert.ok(!r.body.data.files[0].name.includes('/') && !r.body.data.files[0].name.startsWith('.'));
});

console.log('API validation');
await step('unknown tool 404, coming-soon 501', async () => {
  assert.equal((await A.post('/api/tools/pdf/nope', {})).status, 404);
  const r = await A.post('/api/tools/image/remove-background', {}); assert.equal(r.status, 501); assert.equal(r.body.error.code, 'COMING_SOON');
});
await step('option validation 422 (out of range, bad enum, bad colour)', async () => {
  assert.equal((await A.post('/api/tools/qr/generate', { options: { qrType: 'text', data: 'x', size: 99999 } })).status, 422);
  assert.equal((await A.post('/api/tools/qr/generate', { options: { qrType: 'nope' } })).status, 422);
  assert.equal((await A.post('/api/tools/qr/generate', { options: { qrType: 'text', data: 'x', fgColor: 'red' } })).status, 422);
});
await step('file count rules and wrong file kind', async () => {
  const [a] = await A.ids(['a.pdf']);
  const one = await A.post('/api/tools/pdf/merge', { fileIds: [a] }); assert.equal(one.status, 422);
  const [img] = await A.ids(['photo.jpg']);
  const wrong = await A.post('/api/tools/pdf/merge', { fileIds: [a, img] }); assert.equal(wrong.status, 415);
  const dup = await A.post('/api/tools/pdf/merge', { fileIds: [a, a] }); assert.equal(dup.status, 422);
  const bad = await A.post('/api/tools/pdf/merge', { fileIds: ['zzz'] }); assert.equal(bad.status, 422);
});
await step('invalid JSON gives 400, not a stack trace', async () => {
  const r = await A.json('/api/tools/pdf/merge', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{bad' });
  assert.equal(r.status, 400); assert.ok(!JSON.stringify(r.body).includes('at '));
});

console.log('Isolation between sessions');
await step('another session cannot read, download or delete my job and files', async () => {
  await B.json('/api/tools/categories');
  assert.equal((await B.json(`/api/jobs/${mergeJob.id}`)).status, 404);
  assert.equal((await B.req(`/api/jobs/${mergeJob.id}/result`)).status, 404);
  assert.equal((await B.req(mergeJob.outputs[0].downloadUrl)).status, 404);
  assert.equal((await B.json(`/api/jobs/${mergeJob.id}`, { method: 'DELETE' })).status, 404);
  const r = await B.post('/api/tools/pdf/merge', { fileIds: mergeJob.inputs.map((f) => f.id) }); assert.equal(r.status, 400);
});
await step('no session cookie = new session (cannot see others)', async () => {
  const r = await fetch(`${BASE}/api/jobs/${mergeJob.id}`); assert.equal(r.status, 404);
});

console.log('Privacy & retention');
await step('delete job removes files from disk and records', async () => {
  const outKey = fs.readdirSync(CFG.UPLOAD_DIR).length;
  const d = await A.json(`/api/jobs/${mergeJob.id}`, { method: 'DELETE' }); assert.equal(d.status, 200);
  assert.equal((await A.json(`/api/jobs/${mergeJob.id}`)).status, 404);
  assert.equal((await A.req(mergeJob.outputs[0].downloadUrl)).status, 404);
  assert.ok(fs.readdirSync(CFG.UPLOAD_DIR).length < outKey);
});
await step('retention sweeper deletes expired files from disk and database', async () => {
  const { File } = await import('../../src/modules/files/file.model.js');
  const { Job } = await import('../../src/modules/jobs/job.model.js');
  const { sweepExpired } = await import('../../src/services/cleanup.js');
  const { storage } = await import('../../src/services/storage.js');
  await mongoose.connect(CFG.MONGO_URI);
  const j = await A.run('pdf-reverse', await A.ids(['b.pdf']));
  const files = await File.find({ jobId: j.id }); const inputs = await File.find({ _id: { $in: (await Job.findById(j.id)).inputFileIds } });
  const keys = [...files, ...inputs].map((f) => f.storageKey);
  assert.ok(keys.every((k) => fs.existsSync(storage.pathFor(k))));
  await File.updateMany({ storageKey: { $in: keys } }, { expiresAt: new Date(Date.now() - 1000) });
  await Job.updateOne({ _id: j.id }, { expiresAt: new Date(Date.now() - 1000) });
  await sweepExpired({ info() {} });
  assert.ok(keys.every((k) => !fs.existsSync(storage.pathFor(k))));
  assert.equal(await Job.countDocuments({ _id: j.id }), 0);
  assert.equal((await A.json(`/api/jobs/${j.id}`)).status, 404);
  await mongoose.disconnect();
});

console.log('Concurrency limit');
await step('per-session active job cap returns 429', async () => {
  const C = new Session(); await C.json('/api/tools/categories');
  const codes = [];
  for (let i = 0; i < 8; i++) {
    const [id] = await C.ids(['photo.jpg']);
    const r = await C.post('/api/tools/image/adjust', { fileIds: [id], options: { blur: 20 } });
    codes.push(r.status);
  }
  assert.ok(codes.includes(429), codes.join(','));
});

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) { console.log('Failed:', failures.join('; ')); process.exit(1); }
