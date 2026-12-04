// Run against an API started with DEFAULT rate limits.
const BASE = process.env.BASE || 'http://127.0.0.1:5000';
let ok = 0, limited = 0, sawHeaders = false;
for (let i = 0; i < 360; i++) {
  const r = await fetch(`${BASE}/api/tools/categories`);
  if (r.status === 200) ok++; else if (r.status === 429) { limited++; const b = await r.json(); if (b.error.code !== 'RATE_LIMITED') throw new Error('bad body'); } 
  if (r.headers.get('ratelimit-limit') || r.headers.get('ratelimit')) sawHeaders = true;
}
console.log({ ok, limited, sawHeaders });
if (!(ok >= 290 && ok <= 310 && limited >= 50 && sawHeaders)) { console.log('FAIL: rate limiter not behaving'); process.exit(1); }
console.log('rate limiter ok');
