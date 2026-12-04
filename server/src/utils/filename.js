import path from 'node:path';

/** Display-only name. Files are stored under random keys, never under this name. */
export function sanitizeFilename(raw, fallback = 'file') {
  let name = String(raw ?? '');
  name = path.basename(name.replace(/\\/g, '/'));
  name = name.normalize('NFC').replace(/[\u0000-\u001f\u007f<>:"|?*\\/]/g, '_').replace(/^\.+/, '');
  name = name.trim().slice(0, 120);
  return name || fallback;
}

/** multer decodes multipart filenames as latin1; recover the UTF-8 original. */
export function fixMulterName(name) {
  try { return Buffer.from(name, 'latin1').toString('utf8'); } catch { return name; }
}

/** RFC 6266 Content-Disposition with an ASCII fallback. */
export function contentDisposition(name, inline = false) {
  const ascii = name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  return `${inline ? 'inline' : 'attachment'}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}
