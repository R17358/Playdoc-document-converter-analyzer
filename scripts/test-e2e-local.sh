#!/usr/bin/env bash
# Runs the full end-to-end suite WITHOUT Docker, against real services started on localhost.
# Needs on PATH: mongod, redis-server, node (>=20), python3 (3.12). Uses processing/.venv if present.
#   scripts/test-e2e-local.sh          API end-to-end (25 checks)
#   scripts/test-e2e-local.sh --ui     also the browser UI end-to-end (needs: pip install playwright && playwright install chromium)
#   NO_REDIS=1 scripts/test-e2e-local.sh   run with the MongoDB-backed queue (no Redis at all); default uses Redis/BullMQ
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PY="${PYTHON:-$ROOT/processing/.venv/bin/python}"; [ -x "$PY" ] || PY=python3
for c in mongod node; do command -v "$c" >/dev/null || { echo "Missing on PATH: $c"; exit 1; }; done

WORK="$(mktemp -d)"; PIDS=()
cleanup() { for p in "${PIDS[@]:-}"; do kill "$p" 2>/dev/null || true; done; sleep 1; rm -rf "$WORK"; }
trap cleanup EXIT

export NODE_ENV=development PORT=5000 MONGO_URI=mongodb://127.0.0.1:27017/paperlane_test
if [ "${NO_REDIS:-}" = "1" ]; then export REDIS_URL=""; else command -v redis-server >/dev/null || { echo "Missing on PATH: redis-server (or run with NO_REDIS=1)"; exit 1; }; export REDIS_URL=redis://127.0.0.1:6379; fi
export PROCESSING_URL=http://127.0.0.1:8000 PROCESSING_SERVICE_KEY=local-test-key-local-test-key-1234
export UPLOAD_DIR="$WORK/uploads" CORS_ORIGIN=http://localhost:4173 SITE_URL=http://localhost:4173
export RATE_LIMIT_PER_MIN=5000 RATE_LIMIT_HEAVY_PER_MIN=500
mkdir -p "$WORK/uploads" "$WORK/mongo"

"$PY" "$ROOT/server/tests/integration/make-fixtures.py" "$WORK/fixtures"
mongod --dbpath "$WORK/mongo" --bind_ip 127.0.0.1 --port 27017 >"$WORK/mongo.log" 2>&1 & PIDS+=($!)
if [ "${NO_REDIS:-}" != "1" ]; then redis-server --port 6379 --save "" >"$WORK/redis.log" 2>&1 & PIDS+=($!); fi
( cd "$ROOT/processing" && exec "$PY" -m uvicorn app.main:app --host 127.0.0.1 --port 8000 >"$WORK/py.log" 2>&1 ) & PIDS+=($!)
sleep 4
( cd "$ROOT/server" && exec node src/index.js >"$WORK/api.log" 2>&1 ) & PIDS+=($!)
( cd "$ROOT/server" && exec node src/worker.js >"$WORK/worker.log" 2>&1 ) & PIDS+=($!)
for _ in $(seq 1 40); do curl -sf localhost:5000/api/health/worker >/dev/null && break; sleep 1; done
curl -sf localhost:5000/api/health/worker >/dev/null || { echo "Stack did not start. Logs in $WORK"; tail -20 "$WORK"/*.log; exit 1; }

if [ "${NO_REDIS:-}" = "1" ]; then QMODE="MongoDB queue, no Redis"; else QMODE="Redis/BullMQ"; fi
echo "== API end-to-end (queue: $QMODE)"
( cd "$ROOT/server" && FIX="$WORK/fixtures" node tests/integration/e2e.mjs )
if [ "${NO_REDIS:-}" = "1" ]; then
  # separate database: the real worker must not pick up the queue test's fake jobs
  echo "== MongoDB queue tests"
  ( cd "$ROOT/server" && MONGO_URI=mongodb://127.0.0.1:27017/paperlane_queue_test node tests/integration/mongo-queue.mjs )
fi

if [ "${1:-}" = "--ui" ]; then
  echo "== UI end-to-end"
  ( cd "$ROOT/client" && NODE_ENV=production npm run build >/dev/null && (npx vite preview --port 4173 --strictPort >"$WORK/preview.log" 2>&1 & echo $! >"$WORK/preview.pid") )
  PIDS+=("$(cat "$WORK/preview.pid")"); sleep 3
  ( cd "$ROOT/client" && sed "s#/tmp/pl-fixtures#$WORK/fixtures#; s#/tmp/shots#$WORK#" ui-e2e.py > "$WORK/ui-e2e.py" && python3 "$WORK/ui-e2e.py" )
fi
echo "All end-to-end checks passed."
