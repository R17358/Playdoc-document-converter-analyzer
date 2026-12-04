# Feature checklist

Legend: ✅ built and tested · 🟡 built, partly verified · ⬜ not built (shown as "Coming soon" where user-visible)

## Foundation
- ✅ Monorepo, single root `.env`, `npm run setup` / `npm run dev` / `npm start`, env validation, health endpoints (API, Python, worker)
- 🟡 Windows: code paths written (memory-cap fallback, Tesseract/LibreOffice discovery, venv paths) but **not run on Windows**
- ✅ Upload pipeline with content sniffing, limits, sanitization, random storage keys
- ✅ Job queue: BullMQ with Redis **or** MongoDB-backed queue without Redis (both tested); light/heavy lanes, retries for transient errors only, honest progress, cancel while queued
- ✅ Retention sweeper + "Delete my files now"
- ✅ Guest sessions and ownership isolation
- ✅ Rate limiting, centralized errors, Helmet/CSP, OpenAPI docs at /api/docs
- ⬜ Docker/containers (removed on request) · ⬜ S3/R2 storage driver · ⬜ ClamAV hook · ⬜ per-user quotas

## UI
- ✅ Home (hero, universal search with option pre-fill, drop zone, popular, categories, QR/barcode, AI roadmap, privacy), All tools, Category, Tool pages, About, FAQ, Contact, Privacy, Terms, 404
- ✅ Generic uploader (drag/drop, reorder, previews), options form generated from the registry, progress, result (before/after sizes, previews, downloads, scan results)
- ✅ Responsive (checked at 390 px), keyboard-operable search, aria-live status, error boundary
- ✅ SEO per tool: title, canonical, JSON-LD, noindex for coming-soon, sitemap.xml, robots.txt (client-rendered; no SSR/prerender)
- ⬜ Login/Signup/Dashboard/Profile (Phase 9) · ⬜ dark mode · ⬜ camera scanning

## Tools
See README for the 33 working tools. Verified by automated tests with real files.
- ⬜ PDF→Word/Excel/PowerPoint · HTML→PDF · PDF edit/redact/repair/compare/crop · forms & signatures
- ⬜ Background removal / upscaling / enhancement (needs model hosting decisions)
- ⬜ Document scanner (edge detection, perspective) · handwriting OCR
- ⬜ PDF417/Data Matrix/Aztec/Codabar · QR gradients and eye styles
- ⬜ ID/passport photo tools · templates (resume, invoice, …) · archive utilities · AI assistant · media tools

## Known issues / caveats
- Hindi OCR needs `tesseract-ocr-hin` ; untested in the dev environment.
- Compression of text-only PDFs cannot shrink much (reported honestly).
- Office conversions use LibreOffice; layout may differ from Microsoft Office.
- Watermark/page numbers use Latin-1 fonts; other scripts are replaced with "?".
- Pages are client-rendered: search engines that don't run JavaScript will see little. Add prerendering/SSR if SEO is business-critical.
