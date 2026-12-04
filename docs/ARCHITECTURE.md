# Paperlane architecture

```
Browser (React + Vite + Tailwind)       dev: Vite :5173 proxies /api  |  `npm start`: API serves the built app
   │ HTTP(S)
Express API  (:5000)  ── MongoDB (files, jobs; also the job queue when REDIS_URL is empty)
   │   └────── Redis (optional) ── BullMQ queues ("light", "heavy")
   │                         │
   │                  Node worker  ── retention sweeper, heartbeat
   │                         │  HTTP + shared service key (internal network only)
   └─ shared volume ── FastAPI processing service ── one short-lived process per job
                       (PyMuPDF, Pillow, zxing-cpp, Tesseract, LibreOffice, ...)
```

## Decisions

| Topic | Decision | Why |
|---|---|---|
| Queue | **Redis optional.** With `REDIS_URL` set: BullMQ. With it empty (default): the queued `Job` document in MongoDB is the queue, claimed atomically (`findOneAndUpdate`), with per-lane concurrency, retry back-off and recovery of jobs held by a dead worker. Both sit behind `services/jobQueue.js`. | Fewer things to install for one machine; Redis stays available for scale. Python stays a stateless engine. |
| Node ⇄ Python | HTTP on 127.0.0.1 + `X-Service-Key`, compared in constant time | Python listens only on localhost and rejects unauthenticated calls. |
| File passing | Both services use one shared volume; messages carry random 32-hex keys, never paths | Avoids pushing large files through HTTP; makes path traversal structurally impossible. |
| Isolation | Each job runs in its own `spawn`ed process with a hard timeout and (Linux/macOS) a memory cap (`RLIMIT_AS`); concurrency is bounded | A crash, runaway or hostile file cannot take down the service. LibreOffice jobs skip the address-space cap. |
| Progress | Real percentage for upload only; processing is an honest indeterminate bar | The server cannot know how far a conversion is. |
| Ownership | Anonymous guest session (`pl_sid`, 192-bit random, HttpOnly cookie). Every file/job query is scoped to it. | Works without accounts; accounts can later replace `sid` with `userId`. |
| Config | One root `.env` read by Node (dotenv), Python (pydantic-settings) and Vite (`envDir`); relative paths resolve from the project root | One place to edit; API and Python always agree on the shared folder. |
| Tool contract | One registry (`server/src/modules/tools/registry.js`) defines UI form fields, validation, limits, queue and SEO data | A tool is added by one registry entry + one Python function. |
| Validation | Types are detected from file **contents** (magic bytes), never from the name or `Content-Type` | Renamed executables are rejected. |
| Retention | Every file and job gets `expiresAt`; the worker sweeps every minute and removes files from disk first, then records | A TTL index would orphan files on disk, so it is not used. |

## Adding a tool

1. **Python**: write `def my_tool(inputs, opts) -> ToolResult` in `processing/app/engines/…` and add it to that module's `TOOLS` dict with id `"<category>-<slug>"`. Raise `ToolError("friendly message")` for user mistakes.
2. **Registry**: add `tool({ category, slug, name, description, kinds, options: [...] , … })` in `registry.js`. Option fields define both the form and the server-side validation.
3. **CTA/icon**: add a button label to `CTA`; if you use a new icon name, add it to `client/src/lib/icons.jsx`.
4. **Tests**: add a pytest in `processing/tests/` using real generated files. `registry integrity` and “every available tool exists in Python” are checked automatically.

## Not built yet (on purpose)

S3/R2 storage driver (interface is isolated in `server/src/services/storage.js` and the Python `storage.py`), user accounts/dashboard, AI tools, background removal, PDF editing/signing/redaction, document scanner (edge detection), PDF↔Word/Excel/PowerPoint, additional 2D barcodes, ClamAV malware scanning hook, separate `/api/tools/batch` endpoint (multi-file tools already take many files), Zustand/shadcn (not needed so far), TypeScript.
