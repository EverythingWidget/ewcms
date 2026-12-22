// The pre-push hook's question: which slow, browser and tool tests does this push need? Reads
// git's pre-push lines from stdin ("<local ref> <local sha> <remote ref> <remote sha>") and prints
// the test files to run, one per line, nothing when none applies.
//
// A slow test (*.slow.test.mjs: real git, a build, a server or bun) or a browser test
// (*.browser.test.mjs) names the app files it checks on a "// covers: a/b.mjs, some/folder/"
// line. It runs when the push changes one of them (a folder entry ends in /) or the test file
// itself. test/tools runs when the push changes scripts/, src/editor/sandbox/ or src/cli/bin.mjs. A new branch (remote
// sha all zeros) is compared with origin/main.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TOOL_DIRS = ['scripts/', 'src/editor/sandbox/', 'src/cli/bin.mjs'];
// a change to these can change how any test runs, so every gated test runs
const RUN_ALL = new Set(['package.json', 'bun.lock', 'bunfig.toml']);
const ZERO = /^0+$/;
const repo = path.resolve(fileURLToPath(new URL('..', import.meta.url)));

// a git command that failed, or a base that can't be found: the caller runs every gated test
const UNKNOWN = Symbol('unknown changed files');

const git = (args) => {
  const r = spawnSync('git', args, { encoding: 'utf8' });
  return r.status === 0 ? (r.stdout ?? '') : null;
};

/**
 * The files a push changes: for each pushed ref, its commits that the remote does not have yet.
 * Both names of a renamed file count (--no-renames). null when git fails or the base can't be
 * found, so the caller runs every gated test instead of none.
 */
export function pushedFiles(lines) {
  const files = new Set();
  for (const line of lines) {
    const [, local, , remote] = line.trim().split(/\s+/);
    if (!local || ZERO.test(local)) continue; // a deleted branch pushes nothing
    const base = ZERO.test(remote ?? '') ? git(['merge-base', local, 'origin/main'])?.trim() : remote;
    if (!base) return UNKNOWN;
    const out = git(['diff', '--name-only', '--no-renames', `${base}..${local}`]);
    if (out === null) return UNKNOWN;
    for (const f of out.split('\n')) if (f) files.add(f);
  }
  return [...files];
}

/** The entries of a test file's "// covers:" line; none when it has no such line. */
export function coversOf(text) {
  const line = text.match(/^\/\/ covers:(.*)$/m);
  return line ? line[1].split(',').map((s) => s.trim()).filter(Boolean) : [];
}

const covered = (entry, file) => (entry.endsWith('/') ? file.startsWith(entry) : file === entry);

const isGated = (name) => /\.(slow|browser)\.test\.mjs$/.test(name);

/**
 * The tests a push needs. `tests` maps a test file (test/x.slow.test.mjs) to its source text and
 * `tools` lists the files in test/tools; `changed` is the pushed files.
 */
export function testsFor(changed, tests, tools) {
  const gated = Object.entries(tests)
    .filter(([file]) => isGated(file))
    .map(([file]) => file);
  if (changed === null || changed.some((f) => RUN_ALL.has(f))) return [...gated, ...tools].sort();
  const run = Object.entries(tests)
    .filter(([file, text]) => {
      if (!isGated(file)) return false;
      return changed.includes(file) || coversOf(text).some((e) => changed.some((f) => covered(e, f)));
    })
    .map(([file]) => file);
  if (changed.some((f) => TOOL_DIRS.some((d) => f.startsWith(d)))) run.push(...tools);
  else run.push(...tools.filter((f) => changed.includes(f)));
  return run.sort();
}

const posix = (p) => p.split('\\').join('/');

function walkTestFiles(root, dir) {
  const abs = path.join(root, dir);
  if (!existsSync(abs)) return [];
  const out = [];
  const walk = (rel) => {
    for (const ent of readdirSync(path.join(root, rel), { withFileTypes: true })) {
      const child = `${rel}/${ent.name}`;
      if (ent.isDirectory()) walk(child);
      else if (ent.isFile() && ent.name.endsWith('.test.mjs')) out.push(posix(child));
    }
  };
  walk(dir);
  return out;
}

/** Reads the test files of a checkout (every test tree *.test.mjs; tools from test/tools, including nested). */
export function readTests(root = repo) {
  const tests = {};
  const tools = [];
  for (const file of walkTestFiles(root, 'test')) {
    if (file.startsWith('test/tools/')) tools.push(file);
    else tests[file] = readFileSync(path.join(root, file), 'utf8');
  }
  return { tests, tools };
}

if (import.meta.main) {
  const input = readFileSync(0, 'utf8');
  const { tests, tools } = readTests(process.cwd());
  const changed = pushedFiles(input.split('\n').filter(Boolean));
  const run = testsFor(changed === UNKNOWN ? null : changed, tests, tools);
  if (run.length) console.log(run.join('\n'));
}
