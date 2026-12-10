#!/usr/bin/env bun
/**
 * Read-only check: is the editor this run started worth driving? Exit 0 = yes.
 *
 *   bun .cursor/skills/verify-ewcms/scripts/doctor.mjs
 *
 * Checks: the pid is ours and alive, the port answers `?edit`, the server runs THIS checkout's
 * ewcms at its version, it serves the throwaway site copy, and publish is impossible (the copy
 * is not a git repo, so the editor's Publish cannot commit or push anything).
 */
import { alive, readState, repoRoot, runDir, version } from './lib.mjs';
import fs from 'node:fs';
import path from 'node:path';

const checks = [];
const check = (name, ok, detail = '') => checks.push({ name, ok, detail });
const state = readState();
check('state file', !!state, state ? runDir : `none in ${runDir}: run launch.mjs`);
if (state) {
  check('dev server pid alive', alive(state.pid), `pid ${state.pid}`);
  let html = '';
  try {
    const res = await fetch(`${state.url}/?edit`);
    html = await res.text();
    check('editor page answers', res.ok, `${state.url}/?edit -> ${res.status}`);
  } catch (err) {
    check('editor page answers', false, err.message);
  }
  const log = fs.existsSync(state.log) ? fs.readFileSync(state.log, 'utf8') : '';
  const line = log.match(/Editor: .*ewcms (\S+) \((.*)\)/);
  check('ewcms version is this checkout', line?.[1] === version, `${line?.[1]} vs ${version}`);
  check(
    'engine path is this checkout',
    !!line && path.resolve(line[2]) === repoRoot,
    line?.[2] || 'no Editor line in dev.log',
  );
  check('site is the throwaway copy', path.resolve(state.site).startsWith(runDir), state.site);
  try {
    const st = await (await fetch(`${state.url}/__editor/status`)).json();
    check(
      'publish impossible (site copy is not a git repo)',
      st.git === false,
      JSON.stringify(st).slice(0, 80),
    );
  } catch (err) {
    check('editor status endpoint', false, err.message);
  }
  check('page markup looks like the editor', html.includes('<div id="editor"'));
}
for (const c of checks)
  console.log(`${c.ok ? 'ok  ' : 'FAIL'} ${c.name}${c.detail ? ` (${c.detail})` : ''}`);
const bad = checks.filter((c) => !c.ok).length;
console.log(bad ? `NOT READY: ${bad} check(s) failed` : 'READY');
process.exit(bad ? 1 : 0);
