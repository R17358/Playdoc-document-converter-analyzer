#!/usr/bin/env node
// Starts everything with ONE command, reading the single root .env:
//   node scripts/dev.mjs           development: Python + API + worker + Vite (http://localhost:5173)
//   node scripts/dev.mjs --prod    builds the web app, then serves it from the API (http://localhost:5000)
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { ROOT, isWin, venvPython, customPython, c, readEnvFile, canConnect, hostPort, needsNode20 } from './lib.mjs';

needsNode20();
const prod = process.argv.includes('--prod');
const env = { ...readEnvFile(), ...process.env }; // real environment variables (Render, etc.) win over the .env file

// ---- pre-flight checks with friendly messages ----
const problems = [];
if (!fs.existsSync(path.join(ROOT, '.env')) && !process.env.PROCESSING_SERVICE_KEY) problems.push('.env is missing. Run:  npm run setup');
if (!customPython && !fs.existsSync(venvPython)) problems.push('Python environment is missing. Run:  npm run setup');
if (!fs.existsSync(path.join(ROOT, 'server', 'node_modules'))) problems.push('Server packages are missing. Run:  npm run setup');
if (!prod && !fs.existsSync(path.join(ROOT, 'client', 'node_modules'))) problems.push('Client packages are missing. Run:  npm run setup');
if ((env.PROCESSING_SERVICE_KEY || '').length < 16) problems.push('PROCESSING_SERVICE_KEY in .env must be at least 16 characters.');
const mongo = hostPort(env.MONGO_URI || 'mongodb://127.0.0.1:27017', 27017);
const redis = env.REDIS_URL ? hostPort(env.REDIS_URL, 6379) : null; // empty REDIS_URL = no Redis, queue runs in MongoDB
if (mongo && mongo.scheme !== 'mongodb+srv:' && !(await canConnect(mongo.host, mongo.port))) problems.push(`Cannot reach MongoDB at ${mongo.host}:${mongo.port}. Start MongoDB, or put a MongoDB Atlas URL in MONGO_URI.`);
if (redis && !(await canConnect(redis.host, redis.port))) problems.push(`Cannot reach Redis at ${redis.host}:${redis.port}. Start Redis, or leave REDIS_URL empty in .env to run without Redis.`);
if (problems.length) {
  console.error(c.red('\nCannot start yet:\n') + problems.map((p) => `  • ${p}`).join('\n') + '\n');
  process.exit(1);
}

// ---- process management ----
const children = [];
const colors = [c.cyan, c.green, c.yellow, (s) => `\x1b[35m${s}\x1b[0m`];
let n = 0;
function start(name, cmd, args, cwd, extraEnv = {}) {
  const color = colors[n++ % colors.length];
  const child = spawn(cmd, args, { cwd, env: { ...process.env, ...extraEnv }, shell: isWin && !cmd.endsWith('.exe') });
  const out = (stream) => stream.on('data', (d) => String(d).split(/\r?\n/).filter(Boolean).forEach((l) => console.log(`${color(name.padEnd(7))} ${l}`)));
  out(child.stdout); out(child.stderr);
  child.on('exit', (code) => { if (!stopping) { console.log(c.red(`${name} stopped (code ${code}). Shutting everything down.`)); shutdown(1); } });
  children.push(child);
  return child;
}
let stopping = false;
function shutdown(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const ch of children) {
    try { if (isWin) spawnSync('taskkill', ['/pid', String(ch.pid), '/f', '/t']); else ch.kill('SIGTERM'); } catch { /* already gone */ }
  }
  setTimeout(() => process.exit(code), 500);
}
process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

async function waitFor(url, label, ms = 60_000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    try { if ((await fetch(url)).ok) return; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  console.error(c.red(`${label} did not start in time.`)); shutdown(1);
}

// ---- go ----
if (prod) {
  const dist = path.join(ROOT, 'client', 'dist', 'index.html');
  if (!fs.existsSync(dist) || process.argv.includes('--build')) {
    console.log(c.bold('Building the web app…'));
    const r = spawnSync('npm', ['run', 'build'], { cwd: path.join(ROOT, 'client'), stdio: 'inherit', shell: isWin, env: { ...process.env, NODE_ENV: 'production' } });
    if (r.status !== 0) process.exit(1);
  }
}
start('python', venvPython, ['-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', '8000'], path.join(ROOT, 'processing'));
await waitFor('http://127.0.0.1:8000/health/live', 'Python service');
start('api', 'node', ['src/index.js'], path.join(ROOT, 'server'));
const port = env.PORT || '5000';
await waitFor(`http://127.0.0.1:${port}/api/health`, 'API');
start('worker', 'node', ['src/worker.js'], path.join(ROOT, 'server'));
if (!prod) start('web', 'npm', ['run', 'dev'], path.join(ROOT, 'client'));

const url = prod ? `http://localhost:${port}` : 'http://localhost:5173';
console.log(c.bold(`\n  Paperlane is running →  ${c.cyan(url)}`) + c.dim('   (API docs: ' + `http://localhost:${port}/api/docs` + ')'));
console.log(c.dim('  Press Ctrl+C to stop everything.\n'));
