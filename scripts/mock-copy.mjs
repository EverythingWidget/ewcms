/**
 * An agent's standing mockup clone of origin/main (src/editor/sandbox/MOCKUP-PROTOCOL.md §1):
 *
 *   bun run mock:copy -- <dir>          the first time: git clone origin/main at <dir> and bun install;
 *                                       after that: reuse it (no clone, no install)
 *   bun run mock:copy -- <dir> --reset  start a new mockup: fetch, reset --hard origin/main, clean -fd;
 *                                       keeps node_modules, src/editor/sandbox/mocks/ and shots; bun install only
 *                                       when bun.lock changed
 *   bun run mock:copy -- <dir> --check  say whether origin/main moved since the clone was last reset
 *   bun run mock:copy -- <dir> --patch  print the copy's full diff against origin/main, new untracked
 *                                       files included (fixture JSON too); refuses binary files
 *   bun run mock:copy -- <dir> --apply <file>
 *                                       reset to origin/main, then apply a saved patch
 *   bun run mock:copy -- <dir> --shots <file> --port N|auto --out <prefix>
 *                                       fill <port> and <out> in each line of a shots.txt and run
 *                                       the lines with bash in <dir>; stops at the first failure.
 *                                       --port auto: the port of the dev server running in <dir>.
 *                                       Before the first line it loads the editor page once
 *                                       in the shot browser, so a cold Vite optimises its dependencies first (#96)
 *
 * --reset and --apply write changed files in place (truncate and write, never replace or
 * unlink and re-create), so a running dev server's watcher keeps seeing them (#91).
 *
 * Each agent uses its own <dir>. The clone's push URL is disabled (no-push), and the clone is
 * never deleted, re-cloned or reinstalled from scratch. Plain Node + git, no shell.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const args = process.argv.slice(2);
const check = args.includes('--check');
const reset = args.includes('--reset');
const patch = args.includes('--patch');
const applyAt = args.indexOf('--apply');
const applyFile = applyAt >= 0 ? args[applyAt + 1] : undefined;
if (applyAt >= 0 && (!applyFile || applyFile.startsWith('--'))) {
  console.error('usage: bun run mock:copy -- <dir> --apply <file>');
  process.exit(1);
}
const applyPath = applyFile && resolve(applyFile);
const shotsAt = args.indexOf('--shots');
const valueFlags = new Set(['--apply', '--shots', '--port', '--out']);
const flagValue = (name) => {
  const at = args.indexOf(name);
  if (at < 0) return undefined;
  const v = args[at + 1];
  if (v === undefined || v.startsWith('--')) {
    console.error(`usage: bun run mock:copy -- <dir> --shots <file> --port N --out <prefix>`);
    process.exit(1);
  }
  return v;
};
const shotsFile = shotsAt >= 0 ? flagValue('--shots') : undefined;
const shotsPort = flagValue('--port');
const shotsOut = flagValue('--out');
const dir = args.find((a, i) => !a.startsWith('--') && !(valueFlags.has(args[i - 1]) && i > 0));
if (!dir) {
  console.error(
    'usage: bun run mock:copy -- <dir> [--reset] [--check] [--patch] [--apply <file>] [--shots <file> --port N --out <prefix>]',
  );
  process.exit(1);
}
const root = resolve(dir);

/** The ports a process listens on (Linux: its socket fds, looked up in /proc/net/tcp{,6}). */
function listeningPorts(pid) {
  const listening = new Map();
  for (const f of ['/proc/net/tcp', '/proc/net/tcp6']) {
    let text;
    try {
      text = readFileSync(f, 'utf8');
    } catch {
      continue;
    }
    for (const line of text.split('\n').slice(1)) {
      const c = line.trim().split(/\s+/);
      if (c[3] === '0A') listening.set(c[9], parseInt(c[1].split(':')[1], 16));
    }
  }
  const ports = new Set();
  let fds;
  try {
    fds = readdirSync(`/proc/${pid}/fd`);
  } catch {
    return ports;
  }
  for (const fd of fds) {
    try {
      const m = /^socket:\[(\d+)\]$/.exec(readlinkSync(`/proc/${pid}/fd/${fd}`));
      if (m && listening.has(m[1])) ports.add(listening.get(m[1]));
    } catch {
      // fd gone
    }
  }
  return ports;
}

/** The port of the `ewcms dev` server whose working folder is the copy at root (#96). */
function runningPort() {
  const found = new Set();
  for (const pid of readdirSync('/proc').filter((n) => /^\d+$/.test(n))) {
    let cwd;
    let cmd;
    try {
      cwd = readlinkSync(`/proc/${pid}/cwd`);
      cmd = readFileSync(`/proc/${pid}/cmdline`, 'utf8').replaceAll('\0', ' ');
    } catch {
      continue;
    }
    if (cwd !== root || !/ewcms\.mjs\s+dev\b/.test(cmd)) continue;
    for (const port of listeningPorts(pid)) found.add(port);
  }
  if (found.size === 1) return String([...found][0]);
  console.error(
    found.size === 0
      ? `mock:copy --shots --port auto: no dev server is running in ${root}; start one there (bun run dev -- --port auto), or pass the port it printed`
      : `mock:copy --shots --port auto: ${found.size} dev servers are running in ${root} (ports ${[...found].join(', ')}); pass the printed port number`,
  );
  process.exit(1);
}

if (shotsAt >= 0) {
  if (!shotsPort || !shotsOut) {
    console.error('usage: bun run mock:copy -- <dir> --shots <file> --port N|auto --out <prefix>');
    process.exit(1);
  }
  if (!existsSync(resolve(shotsFile))) {
    console.error(`mock:copy --shots: no such file: ${resolve(shotsFile)}`);
    process.exit(1);
  }
  const port = shotsPort === 'auto' ? runningPort() : shotsPort;
  // warm-up: a cold Vite optimises dependencies when the browser loads the editor's scripts, not
  // its HTML, which slowed round 5's first shots; load the editor page once in the shot browser,
  // until its network is idle, before the first shot
  if (/^\d+$/.test(port)) {
    const url = `http://localhost:${port}/?edit`;
    let answering = false;
    try {
      answering = (await fetch(url)).ok;
    } catch {
      // not answering: the shots report it themselves
    }
    if (answering) {
      const { openShot } = await import('./shot.mjs');
      const cwd = process.cwd();
      process.chdir(root); // the shot browser profile of the copy's mockup job
      let shot;
      try {
        shot = await openShot({ width: 1280, height: 800 });
        // network idle, not the ready flag: the scripts (and Vite's optimise) are loaded by then,
        // and a page that never gets ready must not hold the shots
        await shot.page.goto(url, { waitUntil: 'networkidle', timeout: 30000 });
      } catch {
        // the shots report a page that does not get ready themselves
      } finally {
        await shot?.close();
        process.chdir(cwd);
      }
    }
  }
  const lines = readFileSync(resolve(shotsFile), 'utf8')
    .replaceAll('<port>', port)
    .replaceAll('<out>', shotsOut);
  const r = spawnSync('bash', ['-e', '-o', 'pipefail'], {
    cwd: root,
    input: lines,
    stdio: ['pipe', 'inherit', 'inherit'],
  });
  process.exit(r.status ?? 1);
}

const git = (...a) => execFileSync('git', ['-C', root, ...a], { encoding: 'utf8' }).trim();
const short = (h) => h.slice(0, 7);
const isClone = existsSync(resolve(root, '.git'));

if (!isClone) {
  if (existsSync(root) && readdirSync(root).length) {
    console.error(
      `${root}: exists but is not a git clone (an old git-archive copy?). Not touched: pick your own <dir>, or move this one away yourself.`,
    );
    process.exit(1);
  }
  if (check || reset) {
    console.error(`${root}: no clone yet (make it with bun run mock:copy -- ${dir})`);
    process.exit(1);
  }
  const url = execFileSync('git', ['remote', 'get-url', 'origin'], { encoding: 'utf8' }).trim();
  execFileSync('git', ['clone', '-q', '--branch', 'main', url, root], { stdio: 'inherit' });
  git('remote', 'set-url', '--push', 'origin', 'no-push');
  execFileSync('bun', ['install'], { cwd: root, stdio: 'inherit' });
  console.log(`${root}: cloned origin/main ${short(git('rev-parse', 'HEAD'))}, push disabled`);
  process.exit(0);
}

// a clone made before this rule, or by hand: push stays disabled
if (git('remote', 'get-url', '--push', 'origin') !== 'no-push')
  git('remote', 'set-url', '--push', 'origin', 'no-push');

if (patch) {
  const tracked = execFileSync('git', ['-C', root, 'diff', '--binary', 'origin/main'], {
    encoding: 'utf8',
    maxBuffer: 1 << 28,
  });
  const untracked = git('ls-files', '--others', '--exclude-standard', '-z')
    .split('\0')
    .filter(Boolean);
  let out = tracked;
  const binary = [];
  const isBinary = (file) => readFileSync(resolve(root, file)).subarray(0, 8000).includes(0);
  for (const line of tracked.split('\n'))
    if (line.startsWith('Binary files ') || line.startsWith('GIT binary patch')) binary.push(line);
  for (const file of untracked) {
    if (isBinary(file)) {
      binary.push(file);
      continue;
    }
    try {
      execFileSync('git', ['-C', root, 'diff', '--no-index', '--', '/dev/null', file], {
        encoding: 'utf8',
        maxBuffer: 1 << 28,
      });
    } catch (err) {
      if (err.status !== 1) throw err;
      out += err.stdout;
    }
  }
  if (binary.length) {
    console.error(
      `mock:copy --patch: binary files can't go in a patch: ${binary.join(', ')}. Mockup fixtures use media already in the repo.`,
    );
    process.exit(1);
  }
  process.stdout.write(out);
  process.exit(0);
}

if (applyPath) {
  if (!existsSync(applyPath)) {
    console.error(`mock:copy --apply: no such file: ${applyPath}`);
    process.exit(1);
  }
}

if (check) {
  git('fetch', '-q', 'origin');
  const head = git('rev-parse', 'HEAD');
  const main = git('rev-parse', 'origin/main');
  if (head === main) console.log(`up to date: origin/main is ${short(main)}`);
  else
    console.log(
      `origin/main moved: ${short(head)} → ${short(main)} (update: bun run mock:copy -- ${dir} --reset)`,
    );
  process.exit(head === main ? 0 : 1);
}

if (!reset && !applyPath) {
  console.log(`${root}: standing clone reused (HEAD ${short(git('rev-parse', 'HEAD'))})`);
  process.exit(0);
}

const kind = (p) => {
  try {
    const st = lstatSync(p);
    return st.isSymbolicLink() ? 'link' : st.isDirectory() ? 'dir' : 'file';
  } catch {
    return null;
  }
};

/** Every file and symlink under dir, as paths relative to dir. */
function walk(dir, base = '') {
  const out = [];
  for (const name of readdirSync(join(dir, base))) {
    const rel = base ? `${base}/${name}` : name;
    if (kind(join(dir, rel)) === 'dir') out.push(...walk(dir, rel));
    else out.push(rel);
  }
  return out;
}

/** Remove empty parent folders of a removed file, up to (not including) root. */
function pruneDirs(file) {
  for (let d = dirname(join(root, file)); d !== root && d.startsWith(root); d = dirname(d)) {
    try {
      if (readdirSync(d).length) break;
      rmSync(d, { recursive: true });
    } catch {
      break;
    }
  }
}

/**
 * Make the working tree's files (tracked, or untracked and not ignored) the same as the tree in
 * `from`, writing changed files in place: an existing file is truncated and written, so it keeps
 * its inode and a watcher on it sees the change. Only files that go away are unlinked.
 */
function syncInPlace(from) {
  const want = new Map(walk(from).map((f) => [f, true]));
  const have = git('ls-files', '-c', '-o', '--exclude-standard', '-z').split('\0').filter(Boolean);
  for (const file of have)
    if (!want.has(file) && kind(join(root, file)) && kind(join(root, file)) !== 'dir') {
      unlinkSync(join(root, file));
      pruneDirs(file);
    }
  for (const file of want.keys()) {
    const src = join(from, file);
    const dst = join(root, file);
    const srcKind = kind(src);
    let dstKind = kind(dst);
    // a folder where a file goes, or a file where a folder goes
    if (dstKind === 'dir') {
      rmSync(dst, { recursive: true, force: true });
      dstKind = null;
    }
    if (dstKind && dstKind !== srcKind) {
      unlinkSync(dst);
      dstKind = null;
    }
    mkdirSync(dirname(dst), { recursive: true });
    if (srcKind === 'link') {
      const target = readlinkSync(src);
      if (dstKind === 'link' && readlinkSync(dst) === target) continue;
      if (dstKind) unlinkSync(dst);
      symlinkSync(target, dst);
      continue;
    }
    const content = readFileSync(src);
    const mode = lstatSync(src).mode & 0o777;
    if (dstKind === 'file') {
      if (!readFileSync(dst).equals(content)) writeFileSync(dst, content); // 'w': truncate in place
    } else writeFileSync(dst, content);
    if ((lstatSync(dst).mode & 0o777) !== mode) chmodSync(dst, mode);
  }
}

/** Run fn with a temp folder holding the index's files (origin/main after the reset). */
function withIndexTree(fn) {
  const tmp = mkdtempSync(join(tmpdir(), 'mock-copy-tree-'));
  try {
    execFileSync('git', ['-C', root, 'checkout-index', '-a', '-f', `--prefix=${tmp}/`]);
    return fn(tmp);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

const lock = resolve(root, 'bun.lock');
const lockBefore = existsSync(lock) ? readFileSync(lock, 'utf8') : '';
git('fetch', '-q', 'origin');
// --mixed, not --hard: HEAD and the index move to origin/main, the files stay and are then
// written in place below
git('reset', '-q', '--mixed', 'origin/main');
withIndexTree((tree) => syncInPlace(tree));
// -fd, not -fdx: ignored files stay (node_modules, src/editor/sandbox/mocks/, shots)
git('clean', '-q', '-fd');
const lockAfter = existsSync(lock) ? readFileSync(lock, 'utf8') : '';
const installed = lockBefore !== lockAfter || !existsSync(resolve(root, 'node_modules'));
if (installed) execFileSync('bun', ['install'], { cwd: root, stdio: 'inherit' });
console.log(
  `${root}: reset to origin/main ${short(git('rev-parse', 'HEAD'))}` +
    (installed ? ' (bun install: lockfile changed)' : ''),
);
if (applyPath) {
  try {
    // the patch goes onto a temp copy of origin/main; its result is then written in place
    withIndexTree((tree) => {
      // run inside the temp copy: git apply works on its current folder, not on --work-tree
      execFileSync('git', ['apply', '--unsafe-paths', '--whitespace=nowarn', applyPath], {
        cwd: tree,
        env: { ...process.env, GIT_DIR: resolve(root, '.git') },
        stdio: 'inherit',
      });
      syncInPlace(tree);
    });
    console.log(`${root}: applied ${applyPath}`);
  } catch {
    console.error(
      `mock:copy --apply: ${applyPath} did not apply; the copy is reset to origin/main`,
    );
    process.exit(1);
  }
}
const mocks = resolve(root, 'src/editor/sandbox/mocks');
const left = existsSync(mocks) ? readdirSync(mocks).filter((n) => n !== '.gitkeep') : [];
if (left.length)
  console.log(
    `src/editor/sandbox/mocks/ still has ${left.length} file(s), kept: ${left.join(', ')}\n` +
      'Once a mockup is decided, delete its files from src/editor/sandbox/mocks/ (MOCKUP-PROTOCOL.md §3).',
  );
