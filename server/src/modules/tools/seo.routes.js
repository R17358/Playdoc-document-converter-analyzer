import { Router } from 'express';
import { env } from '../../config/env.js';
import { TOOLS } from './registry.js';

const router = Router();
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

router.get('/sitemap.xml', (_req, res) => {
  const base = env.SITE_URL.replace(/\/$/, '');
  const pages = ['/', '/tools', '/about', '/faq', '/contact', '/privacy', '/terms',
    ...TOOLS.filter((t) => t.status === 'available').map((t) => `/tools/${t.seo.slug}`)];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${
    pages.map((p) => `  <url><loc>${esc(base + p)}</loc></url>`).join('\n')}\n</urlset>\n`;
  res.type('application/xml').send(xml);
});

export default router;
