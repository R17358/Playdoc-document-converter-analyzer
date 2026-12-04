import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.MONGO_URI ||= 'mongodb://x'; process.env.REDIS_URL ||= 'redis://x';
process.env.PROCESSING_URL ||= 'http://x'; process.env.PROCESSING_SERVICE_KEY ||= 'k'.repeat(20);

const { sanitizeFilename, contentDisposition } = await import('../../src/utils/filename.js');
const { detectFile } = await import('../../src/utils/fileType.js');
const { TOOLS } = await import('../../src/modules/tools/registry.js');
const { buildOptionsSchema, num, sel, bool, color, text } = await import('../../src/modules/tools/fields.js');

test('sanitizeFilename neutralises traversal and control characters', () => {
  assert.equal(sanitizeFilename('../../etc/passwd'), 'passwd');
  assert.equal(sanitizeFilename('..\\..\\win\\system.ini'), 'system.ini');
  assert.equal(sanitizeFilename('a\u0000b<c>.pdf'), 'a_b_c_.pdf');
  assert.equal(sanitizeFilename('.hidden'), 'hidden');
  assert.equal(sanitizeFilename(''), 'file');
  assert.equal(sanitizeFilename('x'.repeat(500)).length, 120);
  assert.equal(sanitizeFilename('रिपोर्ट.pdf'), 'रिपोर्ट.pdf');
});

test('contentDisposition escapes quotes and keeps unicode names', () => {
  const h = contentDisposition('my "file".pdf');
  assert.ok(!h.includes('"file"'));
  assert.match(contentDisposition('रिपोर्ट.pdf'), /filename\*=UTF-8''%E0%A4/);
  assert.match(contentDisposition('a.png', true), /^inline/);
});

test('options schema coerces, drops unknown keys and rejects bad values', () => {
  const s = buildOptionsSchema([num('n', 'N', { min: 1, max: 10 }), sel('f', 'F', ['a', 'b'], 'a'), bool('b', 'B'), color('c', 'C', '#000000'), text('t', 'T', { maxLength: 5 })]);
  assert.deepEqual(s.parse({ n: '5', f: 'b', b: 'true', c: '#aabbcc', t: 'hi', extra: 1 }), { n: 5, f: 'b', b: true, c: '#aabbcc', t: 'hi' });
  assert.deepEqual(JSON.parse(JSON.stringify(s.parse({ n: '', t: '' }))), {}); // blanks become undefined
  for (const bad of [{ n: 11 }, { n: 'abc' }, { f: 'z' }, { c: 'red' }, { t: 'toolong' }, { b: 'maybe' }]) assert.throws(() => s.parse(bad), undefined, JSON.stringify(bad));
});

test('registry integrity', () => {
  const ids = new Set(), slugs = new Set();
  for (const t of TOOLS) {
    assert.ok(!ids.has(t.id), `dup id ${t.id}`); ids.add(t.id);
    assert.ok(!slugs.has(t.seo.slug), `dup seo slug ${t.seo.slug}`); slugs.add(t.seo.slug);
    assert.equal(t.id, `${t.category}-${t.slug}`);
    assert.ok(t.name && t.description);
    if (t.status === 'available') {
      assert.ok(['light', 'heavy'].includes(t.queue));
      assert.ok(t.max >= t.min && t.max >= 1, t.id);
      assert.ok(t.outputFormats.length, `${t.id} has no output formats`);
      const names = t.options.map((o) => o.name);
      assert.equal(new Set(names).size, names.length, `${t.id} duplicate option names`);
      for (const o of t.options) {
        if (o.type === 'select') assert.ok(o.choices.some((c) => c.value === o.default), `${t.id}.${o.name} default not in choices`);
        if (o.showIf) assert.ok(names.includes(o.showIf.field), `${t.id}.${o.name} showIf field missing`);
      }
      // every default must pass the tool's own validation
      const defaults = Object.fromEntries(t.options.filter((o) => o.default !== undefined).map((o) => [o.name, o.default]));
      assert.doesNotThrow(() => t.schema.parse(defaults), `${t.id} defaults invalid`);
    } else {
      assert.equal(t.status, 'coming_soon');
    }
  }
});

test('detectFile uses content, not extension', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ft-'));
  const w = (n, b) => { const p = path.join(dir, n); fs.writeFileSync(p, b); return p; };
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  assert.deepEqual((await detectFile(w('x.dat', png), 'photo.jpg')).kind, 'image');           // name lies, content wins
  assert.equal((await detectFile(w('a', Buffer.from('%PDF-1.4\n%âãÏÓ\n1 0 obj\n')), 'a.pdf')).kind, 'pdf');
  assert.equal(await detectFile(w('b', Buffer.from('MZ\x90\x00\x03\x00 exe')), 'b.pdf'), null);
  assert.equal(await detectFile(w('c', Buffer.from('plain text')), 'c.png'), null);
  assert.equal((await detectFile(w('d', Buffer.from('a,b\n1,2\n')), 'd.csv')).kind, 'csv');
  assert.equal(await detectFile(w('e', Buffer.from('a,b\0\n')), 'e.csv'), null);               // NUL byte = binary
  assert.equal(await detectFile(w('f', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')), 'f.svg'), null);
  assert.equal(await detectFile(w('g', Buffer.alloc(0)), 'g.csv'), null);
});
