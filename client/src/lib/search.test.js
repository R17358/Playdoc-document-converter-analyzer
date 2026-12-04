import test from 'node:test';
import assert from 'node:assert/strict';
import { searchTools, parseQuery } from './search.js';

// Minimal catalogue slice shaped like the real API response.
const T = (id, category, name, tags, extra = {}) => ({ id, category, name, description: name, tags, status: 'available', inputFormats: [], outputFormats: [], options: [], ...extra });
const tools = [
  T('pdf-compress', 'pdf', 'Compress PDF', ['compress', 'smaller', 'reduce size', 'mb'], { inputFormats: ['PDF'], outputFormats: ['PDF'], options: [{ name: 'targetKB' }] }),
  T('image-compress', 'image', 'Compress image', ['compress', 'smaller image', '100 kb', 'kb'], { inputFormats: ['JPG', 'PNG'], outputFormats: ['JPG', 'PNG'], options: [{ name: 'targetKB' }] }),
  T('image-convert', 'image', 'Convert image', ['png to jpg', 'jpg to png', 'convert image'], { inputFormats: ['JPG', 'PNG', 'WebP'], outputFormats: ['JPG', 'PNG', 'WebP'], options: [{ name: 'format' }] }),
  T('qr-generate', 'qr', 'QR code generator', ['qr', 'qr code', 'website qr', 'link']),
  T('ocr-pdf', 'ocr', 'Scanned PDF to searchable PDF', ['ocr pdf', 'searchable pdf', 'scanned pdf'], { inputFormats: ['PDF'], outputFormats: ['PDF'] }),
  T('image-remove-background', 'image', 'Remove image background', ['remove background', 'transparent background'], { status: 'coming_soon' }),
  T('pdf-merge', 'pdf', 'Merge PDF', ['combine', 'join', 'merge pdf'], { inputFormats: ['PDF'], outputFormats: ['PDF'] }),
];
const top = (q) => searchTools(tools, q)[0];

test('the examples from the product brief find the right tool', () => {
  assert.equal(top('Compress PDF to 2 MB').tool.id, 'pdf-compress');
  assert.equal(top('Convert PNG to JPG').tool.id, 'image-convert');
  assert.equal(top('Make my image 100 KB').tool.id, 'image-compress');
  assert.equal(top('Remove image background').tool.id, 'image-remove-background');
  assert.equal(top('Create a QR code for my website').tool.id, 'qr-generate');
  assert.equal(top('Convert scanned PDF to searchable PDF').tool.id, 'ocr-pdf');
  assert.equal(top('PDF smaller').tool.id, 'pdf-compress');
  assert.equal(top('combine pdfs').tool.id, 'pdf-merge');
});

test('presets are extracted from the query', () => {
  assert.equal(top('Compress PDF to 2 MB').presets.targetKB, 2048);
  assert.equal(top('Make my image 100 KB').presets.targetKB, 100);
  assert.equal(top('Convert PNG to JPG').presets.format, 'jpg');
  assert.deepEqual(parseQuery('shrink to 1.5mb').targetKB, 1536);
});

test('short or nonsense queries return nothing', () => {
  assert.deepEqual(searchTools(tools, 'a'), []);
  assert.deepEqual(searchTools(tools, 'zzzzqqq'), []);
});

test('coming-soon tools rank below equally good available ones', () => {
  const both = [T('a-x', 'pdf', 'Widget tool', ['widget']), T('b-x', 'pdf', 'Widget tool', ['widget'], { status: 'coming_soon' })];
  assert.equal(searchTools(both, 'widget')[0].tool.id, 'a-x');
});
