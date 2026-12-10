#!/usr/bin/env bun
/**
 * Stop the dev server this run started (by the pid launch.mjs recorded, never by name) and remove
 * the run folder. The evidence folder is left alone.
 *
 *   bun .cursor/skills/verify-ewcms/scripts/cleanup.mjs
 */
import fs from 'node:fs';
import { evidenceRoot, killTree, portTaken, readState, runDir } from './lib.mjs';

const state = readState();
if (state) {
  await killTree(state.pid);
  const still = await portTaken(state.port);
  console.log(
    `stopped pid ${state.pid}; port ${state.port} ${still ? 'STILL TAKEN (not ours?)' : 'free'}`,
  );
  if (still) process.exitCode = 1;
} else console.log('no run state: nothing to stop');
fs.rmSync(runDir, { recursive: true, force: true });
console.log(`removed ${runDir}; evidence kept in ${evidenceRoot}`);
