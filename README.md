# Playdoc

An all-in-one document & file utility platform: PDF tools, image tools, QR codes, barcodes, OCR and
document conversion, with **real server-side processing** (no mock results).
Runs **without Docker**, configured by **one `.env` file** in the project root.

* **Web**: React 18 + Vite + Tailwind CSS · **API**: Node 20 + Express + MongoDB (Redis optional) (docs at `/api/docs`)
* **Processing**: Python 3.12 + FastAPI (PyMuPDF, Pillow, zxing-cpp, Tesseract, LibreOffice)

## 1. Install these first

| Needed for | Program | Notes |
|---|---|---|
| everything | **Node.js 20+** and **Python 3.12** | Python: tick "Add python.exe to PATH" on Windows |
| everything | **MongoDB** | local install **or** free MongoDB Atlas URL in `.env` |
| *optional* | **Redis** | **Not needed.** Leave `REDIS_URL` empty and the job queue runs inside MongoDB. Add Redis later only for heavy traffic or several worker machines |
| OCR tools (optional) | **Tesseract** (+ Hindi language data `hin.traineddata`) | Windows installer: UB-Mannheim build |
| Word/Excel/PPT → PDF (optional) | **LibreOffice** | |

Optional programs only affect their own tools: if one is missing, that tool shows a clear message and everything else keeps working.
No MongoDB to install? Put a free MongoDB Atlas URL into `MONGO_URI` in `.env` (example is in the file).

## 2. Set up and run (3 commands)

```bash
npm run setup     # creates .env (with a random key), the Python environment, installs all packages
# (optional) open .env and adjust anything you like. It is the only config file.
npm run dev       # starts Python + API + worker + website, all together
```

Open **http://localhost:5173**. Press `Ctrl+C` once to stop everything.

If something is not ready, `npm run dev` tells you exactly what (for example "Cannot reach MongoDB at 127.0.0.1:27017") instead of crashing.
`setup` is safe to run again; it keeps your existing `.env`.

**Single-port mode** (builds the website once and serves it from the API): `npm start` → **http://localhost:5000**.
Use `node scripts/dev.mjs --prod --build` to force a rebuild after changing the client.

> Prefer the manual way? Everything reads the root `.env`; run these in four terminals:
> `processing/.venv/.../python -m uvicorn app.main:app --port 8000` (inside `processing/`), `node src/index.js` and `node src/worker.js` (inside `server/`), `npm run dev` (inside `client/`).

### Windows notes
* Run the commands in **PowerShell** or Command Prompt, from the project folder.
* The program looks for Tesseract and LibreOffice in `C:\Program Files\…`. If you installed them elsewhere, set `TESSERACT_CMD` / `SOFFICE_PATH` in `.env`.
* The per-job memory cap is Linux/macOS only. On Windows it is ignored (jobs still have a time limit).
* This project was developed and tested on Linux. The Windows code paths are written carefully but **were not run on Windows**. If anything fails, send the error text. WSL2 (Ubuntu) is the fallback and behaves like the tested setup.

## The single `.env`

[`.env.example`](.env.example) lists every setting with comments (database URLs, ports, upload folder, retention minutes,
limits, tool locations, web-app values). Real environment variables override the file. Relative paths (like `./data/uploads`) are
relative to the project root, so the API and Python service always agree on the shared upload folder.
The API refuses to start if `PROCESSING_SERVICE_KEY` is missing or shorter than 16 characters.

## What works today (33 tools)

| Category | Tools |
|---|---|
| PDF | Merge · Split (ranges/every N/each) · Extract pages · Delete pages · Rearrange/duplicate pages · Reverse · Rotate · **Compress (incl. target size)** · Images→PDF · PDF→images · PDF→text · Watermark · Page numbers · Password protect (AES-256) · Unlock (requires the password) |
| Image | Convert (JPG/PNG/WebP/GIF/BMP/TIFF, HEIC input) · **Compress to a target KB** · Resize · Crop · Rotate/flip · Adjust & filters · Remove EXIF |
| QR | Generator (URL, text, Wi-Fi, vCard, phone, email, SMS, WhatsApp, location, UPI, event; colours, dot styles, logo, PNG/JPG/SVG/PDF) · Scanner (images/PDF, multiple codes) · Bulk from CSV/Excel with printable label sheet |
| Barcode | Generator (Code 128, Code 39, EAN-13, EAN-8, UPC-A, ITF; correct check digits; PNG/SVG/PDF) · Scanner · Bulk from CSV/Excel |
| OCR | Image→text · Scanned PDF→searchable PDF or text (English; Hindi when Hindi language data is installed) |
| Documents | Word/Excel/PowerPoint/ODT/RTF/TXT/CSV → PDF (LibreOffice) · Excel→CSV · CSV→Excel |

Plus natural-language tool search that pre-fills options ("Compress PDF to 2 MB", "Make my image 100 KB", "PNG to JPG"),
a home-page drop zone that suggests tools for a file, per-tool SEO, and a responsive, keyboard-accessible UI.

**Coming soon** (shown as such, never pretending to work): PDF→Word/Excel/PowerPoint, PDF editing/redaction/repair/compare,
HTML→PDF, background removal, upscaling, document scanner, live camera scanning, PDF417/Data Matrix/Aztec, ID photos,
signing & forms, AI tools, user accounts. Full honest status: [`docs/CHECKLIST.md`](docs/CHECKLIST.md).

## Tests

```bash
cd processing && .venv/bin/python -m pip install -r requirements-dev.txt && .venv/bin/python -m pytest
#   Windows: .venv\Scripts\python -m pip install -r requirements-dev.txt  then  .venv\Scripts\python -m pytest   (84 tests, real files)
npm test                                           # Node unit tests (5) + search tests (4)
scripts/test-e2e-local.sh                 # 25 API end-to-end checks with Redis/BullMQ (Linux/macOS/WSL; needs mongod + redis-server on PATH)
NO_REDIS=1 scripts/test-e2e-local.sh      # same 25 checks with the MongoDB queue (no Redis) + 6 queue tests (two competing workers, lanes, retry delay, crash recovery)
scripts/test-e2e-local.sh --ui            # + 22 browser checks (pip install playwright && playwright install chromium)
```

**How this was tested:** engines were fed real generated PDFs/images/QR codes/barcodes and round-tripped (generate → scan,
OCR of rendered text, LibreOffice on a real file). Node + Python + MongoDB (with and without Redis) + worker were started together from a fresh
unzip using `npm run setup` / `npm start` and exercised over HTTP (upload, jobs, downloads, validation, session isolation, retention
sweep, rate limiting). The UI was driven in headless Chromium (including mobile width).
**Not tested:** Windows, Hindi OCR (language data unavailable in the test environment; the app reports a clear error when it is missing),
HEIC/AVIF input, real-world load.

## API in 30 seconds

```bash
curl -c jar -F files=@a.pdf -F files=@b.pdf localhost:5000/api/files/upload        # → file ids
curl -b jar -H 'content-type: application/json' \
     -d '{"fileIds":["<id1>","<id2>"],"options":{}}' localhost:5000/api/tools/pdf/merge   # → 202 {jobId}
curl -b jar localhost:5000/api/jobs/<jobId>                                          # poll until completed
curl -b jar -OJ localhost:5000/api/jobs/<jobId>/result                               # download
```

## Security measures (implemented)

Content-based file type detection, size/count limits, sanitized display names with random on-disk names, no user-controlled paths,
guest-session ownership checks on every file and job, rate limiting (general + stricter on upload/run), per-session active-job cap,
Helmet CSP/headers, Zod validation of every option, centralized errors without stack traces, Python service bound to 127.0.0.1 with a
constant-time key check, per-job process isolation with a hard timeout (and memory cap on Linux/macOS), image decompression-bomb and PDF
page limits, SVG results served with a sandbox CSP, CSV exports protected against formula injection, scanned links never opened
automatically, automatic file deletion and a "Delete my files now" button.
Not yet: malware scanning, per-user quotas, archive tools (so no ZIP-bomb handling needed yet).

## Putting it on the internet

Run `npm start` behind a TLS-terminating reverse proxy (Caddy/nginx/Cloudflare), then set in `.env`:
`SITE_URL`, `CORS_ORIGIN` to your https domain and `COOKIE_SECURE=true`; use authenticated MongoDB/Redis; keep the Python port (8000) closed
to the outside. Use a process manager (systemd, PM2) to keep `npm start` running. Review the Privacy/Terms templates with a lawyer first.

## Project layout

```
.env.example   the one config file (copy = .env)
scripts/       setup.mjs, dev.mjs (one-command start), test-e2e-local.sh
client/        React app (pages, components, hooks, lib)
server/        Express API, BullMQ worker, tool registry, OpenAPI (docs/openapi.yaml), tests
processing/    FastAPI service: engines/ (pdf, image, qr, scan, barcode, ocr, office), core/ (runner, storage, security), tests/
docs/          ARCHITECTURE.md, CHECKLIST.md
```
