#!/usr/bin/env bun
/**
 * Start a throwaway ewcms editor for verification.
 *
 *   bun .cursor/skills/verify-ewcms/scripts/launch.mjs
 *
 * Copies the frozen test site (test/fixtures/site-b) into VERIFY_RUN/site, starts
 * `ewcms dev` on it on a free port (VERIFY_PORT, else the first free one from 5391) and waits
 * until the editor is drawn (the ready flag), not just until the port answers.
 * Prints `READY url=… run=… evidence=… pid=…`. Stop it with cleanup.mjs.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  alive,
  evidenceRoot,
  fixtureSite,
  loadShot,
  portTaken,
  readState,
  repoRoot,
  runDir,
  siteDir,
  sleep,
  stateFile,
  version,
} from './lib.mjs';

const old = readState();
if (old && alive(old.pid)) {
  console.error(
    `launch: a run is already up (pid ${old.pid}, ${old.url}). Drive it, or run cleanup.mjs first; ` +
      'set VERIFY_RUN to a second folder for a second instance.',
  );
  process.exit(1);
}
fs.rmSync(runDir, { recursive: true, force: true });
fs.mkdirSync(runDir, { recursive: true });

let port = Number(process.env.VERIFY_PORT) || 0;
if (port) {
  if (await portTaken(port)) {
    console.error(`launch: port ${port} is taken (not by this run). Pick another VERIFY_PORT.`);
    process.exit(1);
  }
} else {
  port = 5400;
  while (await portTaken(port)) port++;
}

// the site: a copy, so saves never touch the repo. Its widget imports `ewcms`, so ewcms is linked in.
fs.cpSync(fixtureSite, siteDir, { recursive: true });
fs.mkdirSync(path.join(siteDir, 'node_modules'));
fs.symlinkSync(repoRoot, path.join(siteDir, 'node_modules', 'ewcms'), 'junction');

const log = path.join(runDir, 'dev.log');
const out = fs.openSync(log, 'w');
// --no-images: skip the image-size build (not needed to drive the editor)
const child = spawn(
  process.execPath,
  [
    path.join(repoRoot, 'src', 'cli', 'bin.mjs'),
    'dev',
    '--root',
    siteDir,
    '--port',
    String(port),
    '--no-images',
  ],
  { cwd: repoRoot, detached: true, stdio: ['ignore', out, out], windowsHide: true },
);
child.unref();
const url = `http://localhost:${port}`;
fs.writeFileSync(
  stateFile,
  JSON.stringify(
    {
      pid: child.pid,
      port,
      url,
      site: siteDir,
      repo: repoRoot,
      log,
      version,
      startedAt: new Date().toISOString(),
    },
    null,
    2,
  ),
);

// 1. the dev server answers
let up = false;
for (let i = 0; i < 240 && alive(child.pid) && !up; i++) {
  try {
    up = (await fetch(`${url}/?edit`)).ok;
  } catch {
    await sleep(250);
  }
}
if (!up) {
  console.error(
    `launch: the dev server did not come up. Log: ${log}\n${fs.readFileSync(log, 'utf8').slice(-1500)}`,
  );
  process.exit(1);
}

// 2. the editor draws (data-ready="ok"): waits out the cold compile
const { openShot, waitReady } = await loadShot();
const shot = await openShot({ width: 1440, height: 900 });
try {
  await shot.page.goto(`${url}/?edit`, { waitUntil: 'commit' });
  const r = await Promise.race([
    waitReady(shot.page),
    sleep(180_000).then(() => ({ state: 'timeout' })),
  ]);
  if (r.state !== 'ok') throw new Error(`the editor is not ready: ${r.state} ${r.error || ''}`);
} catch (err) {
  console.error(`launch: ${err.message}. Log: ${log}`);
  process.exitCode = 1;
} finally {
  await shot.close();
}
if (process.exitCode) process.exit(1);
console.log(`READY url=${url}/?edit run=${runDir} evidence=${evidenceRoot} pid=${child.pid}`);
process.exit(0); // the detached dev server keeps running; nothing of ours should hold the event loop
