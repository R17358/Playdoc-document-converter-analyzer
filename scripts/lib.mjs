// Small helpers shared by setup.mjs and dev.mjs (Node built-ins only).
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const isWin = process.platform === 'win32';
// PYTHON_BIN overrides the venv (used in cloud/container deployments where Python is installed system-wide)
export const customPython = !!process.env.PYTHON_BIN;
export const venvPython = process.env.PYTHON_BIN || path.join(ROOT, 'processing', '.venv', isWin ? 'Scripts/python.exe' : 'bin/python');

export const c = {
  red: (s) => `\x1b[31m${s}\x1b[0m`, green: (s) => `\x1b[32m${s}\x1b[0m`, yellow: (s) => `\x1b[33m${s}\x1b[0m`,
  cyan: (s) => `\x1b[36m${s}\x1b[0m`, bold: (s) => `\x1b[1m${s}\x1b[0m`, dim: (s) => `\x1b[2m${s}\x1b[0m`,
};

/** Minimal .env parser (KEY=VALUE, # comments, optional quotes). */
export function readEnvFile(file = path.join(ROOT, '.env')) {
  const out = {};
  if (!fs.existsSync(file)) return out;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m || line.trim().startsWith('#')) continue;
    out[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
  return out;
}

export const hasCommand = (cmd) => {
  const r = spawnSync(isWin ? 'where' : 'which', [cmd], { stdio: 'ignore' });
  return r.status === 0;
};

/** Can we open a TCP connection? */
export function canConnect(host, port, timeout = 1500) {
  return new Promise((resolve) => {
    const s = net.connect({ host, port, timeout });
    s.once('connect', () => { s.destroy(); resolve(true); });
    s.once('timeout', () => { s.destroy(); resolve(false); });
    s.once('error', () => resolve(false));
  });
}

export function hostPort(url, defPort) {
  try { const u = new URL(url); return { host: u.hostname, port: Number(u.port) || defPort, scheme: u.protocol }; } catch { return null; }
}

export function needsNode20() {
  const major = Number(process.versions.node.split('.')[0]);
  if (major < 20) { console.error(c.red(`Node.js 20 or newer is required (you have ${process.versions.node}). Install it from https://nodejs.org`)); process.exit(1); }
}
