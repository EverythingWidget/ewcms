// The pre-push hook's question: does this push change the developer tools (scripts/, sandbox/,
// bin/)? Reads git's pre-push lines from stdin ("<local ref> <local sha> <remote ref> <remote
// sha>"), exits 0 when a pushed commit touches one of them, 1 when not (so the hook runs
// `bun run test:tools` only then). A new branch (remote sha all zeros) is compared with origin/main.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const TOOL_DIRS = ['scripts/', 'sandbox/', 'bin/'];
const ZERO = /^0+$/;

const git = (args) => spawnSync('git', args, { encoding: 'utf8' }).stdout ?? '';

/** The files a push changes: for each pushed ref, its commits that the remote does not have yet. */
export function pushedFiles(lines) {
  const files = new Set();
  for (const line of lines) {
    const [, local, , remote] = line.trim().split(/\s+/);
    if (!local || ZERO.test(local)) continue; // a deleted branch pushes nothing
    const base = ZERO.test(remote) ? git(['merge-base', local, 'origin/main']).trim() : remote;
    const range = base ? `${base}..${local}` : local;
    for (const f of git(['diff', '--name-only', range]).split('\n')) if (f) files.add(f);
  }
  return [...files];
}

export const touchesTools = (files) => files.some((f) => TOOL_DIRS.some((d) => f.startsWith(d)));

if (import.meta.main) {
  const input = readFileSync(0, 'utf8');
  process.exit(touchesTools(pushedFiles(input.split('\n').filter(Boolean))) ? 0 : 1);
}
