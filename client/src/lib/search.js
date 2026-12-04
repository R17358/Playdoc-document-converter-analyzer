// Natural-language tool search. Pure functions so they are easy to test.
const STOP = new Set(['to', 'a', 'an', 'the', 'my', 'for', 'of', 'into', 'me', 'i', 'want', 'need', 'please', 'make', 'create', 'file', 'online', 'on', 'from', 'with', 'and', 'it', 'this']);
const SYN = { jpeg: 'jpg', photo: 'image', picture: 'image', pic: 'image', photos: 'image', images: 'image', word: 'docx', doc: 'docx', excel: 'xlsx', smaller: 'compress', shrink: 'compress', reduce: 'compress', ppt: 'pptx', powerpoint: 'pptx', scan: 'scan', barcodes: 'barcode', qrcode: 'qr' };
const FORMATS = ['png', 'jpg', 'webp', 'pdf', 'docx', 'xlsx', 'csv', 'txt', 'gif', 'bmp', 'tiff', 'heic', 'svg'];

export const tokenize = (q) =>
  q.toLowerCase().replace(/[^a-z0-9.\s+-]/g, ' ').split(/\s+/).filter(Boolean)
    .map((t) => SYN[t] ?? t).filter((t) => !STOP.has(t));

export function parseQuery(q) {
  const text = q.toLowerCase();
  const size = text.match(/(\d+(?:\.\d+)?)\s*(kb|mb)\b/);
  const targetKB = size ? Math.round(parseFloat(size[1]) * (size[2] === 'mb' ? 1024 : 1)) : null;
  const fmt = text.match(/\b(\w+)\s+to\s+(\w+)\b/);
  const norm = (f) => (f === 'jpeg' ? 'jpg' : f === 'word' ? 'docx' : f === 'excel' ? 'xlsx' : f);
  const from = fmt && FORMATS.includes(norm(fmt[1])) ? norm(fmt[1]) : null;
  const to = fmt && FORMATS.includes(norm(fmt[2])) ? norm(fmt[2]) : null;
  return { tokens: tokenize(q), targetKB, from, to };
}

export function searchTools(tools, query, limit = 6) {
  const q = query.trim();
  if (q.length < 2) return [];
  const { tokens, targetKB, from, to } = parseQuery(q);
  const scored = [];
  for (const t of tools) {
    const name = t.name.toLowerCase();
    const tags = (t.tags ?? []).map((x) => x.toLowerCase());
    const desc = t.description.toLowerCase();
    const inF = (t.inputFormats ?? []).map((x) => x.toLowerCase());
    const outF = (t.outputFormats ?? []).map((x) => x.toLowerCase());
    let score = 0;
    for (const tok of tokens) {
      if (name.includes(tok)) score += 3;
      if (tags.some((x) => x === tok || x.split(' ').includes(tok))) score += 4;
      else if (tags.some((x) => x.includes(tok))) score += 2;
      if (t.category === tok) score += 2;
      if (inF.includes(tok) || outF.includes(tok)) score += 2;
      if (desc.includes(tok)) score += 1;
    }
    if (from && to) {
      if (tags.includes(`${from} to ${to}`)) score += 10;
      else if (inF.includes(from) && outF.includes(to)) score += 6;
    }
    if (score <= 0) continue;
    if (t.status !== 'available') score *= 0.6;
    const presets = {};
    const has = (n) => t.options?.some((o) => o.name === n);
    if (targetKB && has('targetKB')) presets.targetKB = targetKB;
    if (to && t.id === 'image-convert' && ['jpg', 'png', 'webp', 'gif', 'bmp', 'tiff'].includes(to)) presets.format = to;
    scored.push({ tool: t, score, presets });
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, limit);
}
