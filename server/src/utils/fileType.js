import fs from 'node:fs/promises';
import path from 'node:path';
import { fileTypeFromFile } from 'file-type';

// Detected extension -> logical kind. Detection is by CONTENT (magic bytes), never by file name.
const BINARY_KINDS = {
  pdf: 'pdf',
  jpg: 'image', png: 'image', webp: 'image', gif: 'image', bmp: 'image', tif: 'image',
  heic: 'image', heif: 'image', avif: 'image',
  xlsx: 'xlsx',
  docx: 'office', pptx: 'office', odt: 'office', ods: 'office', odp: 'office', rtf: 'office',
  cfb: 'office', // legacy .doc/.xls/.ppt container; refined below using the file name
};
const LEGACY_EXT = new Set(['doc', 'xls', 'ppt']);
const TEXT_EXT = { csv: 'csv', txt: 'text' };

/**
 * @returns {Promise<{kind:string, ext:string, mime:string}|null>} null = not an allowed type
 */
export async function detectFile(filePath, originalName = '') {
  const claimed = path.extname(originalName).slice(1).toLowerCase();
  const found = await fileTypeFromFile(filePath);
  if (found) {
    const kind = BINARY_KINDS[found.ext];
    if (!kind) return null;
    if (found.ext === 'cfb') {
      return LEGACY_EXT.has(claimed) ? { kind: 'office', ext: claimed, mime: found.mime } : null;
    }
    return { kind, ext: found.ext === 'tif' ? 'tiff' : found.ext, mime: found.mime };
  }
  // Plain text has no magic bytes: accept csv/txt only if it really looks like text.
  if (TEXT_EXT[claimed]) {
    const fh = await fs.open(filePath, 'r');
    try {
      const buf = Buffer.alloc(8192);
      const { bytesRead } = await fh.read(buf, 0, 8192, 0);
      if (bytesRead === 0) return null;
      if (buf.subarray(0, bytesRead).includes(0)) return null; // NUL byte => binary
      return { kind: TEXT_EXT[claimed], ext: claimed, mime: claimed === 'csv' ? 'text/csv' : 'text/plain' };
    } finally { await fh.close(); }
  }
  return null;
}
