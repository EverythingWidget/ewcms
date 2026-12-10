/**
 * Shared bits of the verify-ewcms helpers (launch, doctor, drive, cleanup).
 * Run state lives in one folder (VERIFY_RUN), proof lives in another (VERIFY_EVIDENCE).
 * Cleanup removes the first and never the second.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

/** The ewcms checkout this skill sits in (<repo>/.cursor/skills/verify-ewcms/scripts), or VERIFY_REPO. */
export const repoRoot = path.resolve(process.env.VERIFY_REPO || path.join(here, '../../../..'));
const pkg = path.join(repoRoot, 'package.json');
if (!fs.existsSync(pkg) || JSON.parse(fs.readFileSync(pkg, 'utf8')).name !== 'ewcms')
  throw new Error(`${repoRoot} is not the ewcms repo (set VERIFY_REPO)`);
export const version = JSON.parse(fs.readFileSync(pkg, 'utf8')).version;

/** Throwaway run folder: the site copy, dev.log, state.json. Removed by cleanup. */
export const runDir = path.resolve(
  process.env.VERIFY_RUN || path.join(os.tmpdir(), 'verify-ewcms-run'),
);
/** Proof folder (screenshots, content before/after). Never removed by cleanup. */
export const evidenceRoot = path.resolve(
  process.env.VERIFY_EVIDENCE || path.join(os.tmpdir(), 'verify-ewcms-evidence'),
);
export const siteDir = path.join(runDir, 'site');
export const stateFile = path.join(runDir, 'state.json');
/** The site the skill drives: a frozen test site that ewcms itself ships. */
export const fixtureSite = path.join(repoRoot, 'test', 'fixtures', 'site-b');

export const readState = () =>
  fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, 'utf8')) : null;

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err.code === 'EPERM';
  }
}

/** true when something answers on the port (vite binds localhost: ::1 or 127.0.0.1). */
export function portTaken(port) {
  const tryHost = (host) =>
    new Promise((resolve) => {
      const s = net.connect({ port, host });
      s.once('connect', () => (s.destroy(), resolve(true)));
      s.once('error', () => resolve(false));
    });
  return Promise.all([tryHost('127.0.0.1'), tryHost('::1')]).then((r) => r.some(Boolean));
}

/** Stop the dev server this run started: its whole process group (the pid is the group leader). */
export async function killTree(pid) {
  if (!alive(pid)) return;
  if (process.platform === 'win32') {
    try {
      execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' });
    } catch {
      // already gone
    }
    return;
  }
  for (const sig of ['SIGTERM', 'SIGKILL']) {
    try {
      process.kill(-pid, sig);
    } catch {
      // group already gone
    }
    for (let i = 0; i < 20 && alive(pid); i++) await sleep(100);
    if (!alive(pid)) return;
  }
}

/** The repo's own headless-Chrome launcher (scripts/shot.mjs: Chrome profile of its own, ready flag). */
export const loadShot = () =>
  import(pathToFileURL(path.join(repoRoot, 'scripts', 'shot.mjs')).href);

export const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
