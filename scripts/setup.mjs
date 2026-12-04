#!/usr/bin/env node
// One-time setup: creates the Python environment, installs everything, and creates .env with a random key.
//   node scripts/setup.mjs      (or: npm run setup)
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, isWin, venvPython, c, readEnvFile, hasCommand, canConnect, hostPort, needsNode20 } from './lib.mjs';

needsNode20();
const run = (cmd, args, cwd = ROOT) => {
  console.log(c.dim(`\n$ ${cmd} ${args.join(' ')}   (in ${path.relative(ROOT, cwd) || '.'})`));
  const r = spawnSync(cmd, args, { cwd, stdio: 'inherit', shell: isWin });
  if (r.status !== 0) { console.error(c.red(`\nFailed: ${cmd} ${args.join(' ')}`)); process.exit(1); }
};

// 1) .env (single config file for the whole project)
const envFile = path.join(ROOT, '.env');
if (!fs.existsSync(envFile)) {
  const key = crypto.randomBytes(32).toString('hex');
  const text = fs.readFileSync(path.join(ROOT, '.env.example'), 'utf8').replace(/^PROCESSING_SERVICE_KEY=.*$/m, `PROCESSING_SERVICE_KEY=${key}`);
  fs.writeFileSync(envFile, text);
  console.log(c.green('Created .env with a new random PROCESSING_SERVICE_KEY'));
} else console.log(c.green('.env already exists (kept as is)'));

// 2) Python virtual environment
if (!fs.existsSync(venvPython)) {
  let py = null;
  for (const cand of isWin ? [['py', '-3'], ['python'], ['python3']] : [['python3'], ['python']]) {
    const r = spawnSync(cand[0], [...cand.slice(1), '--version'], { encoding: 'utf8', shell: isWin });
    if (r.status === 0 && /Python 3\.(\d+)/.test(r.stdout + r.stderr)) { py = cand; const minor = Number(RegExp.$1); if (minor < 11) console.log(c.yellow(`Python 3.${minor} found. 3.12 is recommended (what this was tested with).`)); break; }
  }
  if (!py) { console.error(c.red('Python 3 was not found. Install Python 3.12 from https://www.python.org/downloads/ (tick "Add python.exe to PATH") and run setup again.')); process.exit(1); }
  run(py[0], [...py.slice(1), '-m', 'venv', 'processing/.venv']);
}
run(venvPython, ['-m', 'pip', 'install', '--upgrade', 'pip']);
run(venvPython, ['-m', 'pip', 'install', '-r', 'requirements.txt'], path.join(ROOT, 'processing'));

// 3) Node packages
run('npm', ['install', '--no-audit', '--no-fund'], path.join(ROOT, 'server'));
run('npm', ['install', '--no-audit', '--no-fund'], path.join(ROOT, 'client'));

// 4) Report on the things setup cannot install for you
console.log(c.bold('\n── Checking the rest of your system ──'));
const env = { ...readEnvFile() };
const mongo = hostPort(env.MONGO_URI || 'mongodb://127.0.0.1:27017', 27017);
const redis = env.REDIS_URL ? hostPort(env.REDIS_URL, 6379) : null;
const row = (ok, label, help) => console.log(`${ok ? c.green('  ✔') : c.yellow('  ✘')} ${label}${ok ? '' : c.dim('  → ' + help)}`);
row(mongo?.scheme === 'mongodb+srv:' || (mongo && await canConnect(mongo.host, mongo.port)), 'MongoDB reachable', 'install MongoDB Community, or use a free MongoDB Atlas URL in MONGO_URI');
if (!redis) console.log(c.green('  ✔') + ' Redis not used (REDIS_URL is empty: the job queue runs inside MongoDB)');
else row(await canConnect(redis.host, redis.port), 'Redis reachable', 'start Redis, or empty REDIS_URL in .env to run without it');
row(hasCommand('tesseract') || !!env.TESSERACT_CMD || (isWin && fs.existsSync('C:/Program Files/Tesseract-OCR/tesseract.exe')), 'Tesseract (OCR tools)', 'optional: install Tesseract, plus the Hindi language data for Hindi OCR');
row(hasCommand('soffice') || !!env.SOFFICE_PATH || (isWin && fs.existsSync('C:/Program Files/LibreOffice/program/soffice.exe')), 'LibreOffice (Word/Excel/PowerPoint to PDF)', 'optional: install LibreOffice');
console.log(c.bold('\nDone. Start everything with:  ') + c.cyan('npm run dev') + c.bold('   (or: node scripts/dev.mjs)'));
