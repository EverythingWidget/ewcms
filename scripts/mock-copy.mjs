/**
 * An agent's standing mockup clone of origin/main (sandbox/MOCKUP-PROTOCOL.md §1):
 *
 *   bun run mock:copy -- <dir>          the first time: git clone origin/main at <dir> and bun install;
 *                                       after that: reuse it (no clone, no install)
 *   bun run mock:copy -- <dir> --reset  start a new mockup: fetch, reset --hard origin/main, clean -fd;
 *                                       keeps node_modules, sandbox/mocks/ and shots; bun install only
 *                                       when bun.lock changed
 *   bun run mock:copy -- <dir> --check  say whether origin/main moved since the clone was last reset
 *   bun run mock:copy -- <dir> --patch  print the copy's full diff against origin/main, new untracked
 *                                       files included (fixture JSON too); refuses binary files
 *   bun run mock:copy -- <dir> --apply <file>
 *                                       reset to origin/main, then apply a saved patch
 *
 * Each agent uses its own <dir>. The clone's push URL is disabled (no-push), and the clone is
 * never deleted, re-cloned or reinstalled from scratch. Plain Node + git, no shell.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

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
const dir = args.find((a, i) => !a.startsWith('--') && !(applyAt >= 0 && i === applyAt + 1));
if (!dir) {
  console.error('usage: bun run mock:copy -- <dir> [--reset] [--check] [--patch] [--apply <file>]');
  process.exit(1);
}
const root = resolve(dir);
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
  const untracked = git('ls-files', '--others', '--exclude-standard', '-z').split('\0').filter(Boolean);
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

const lock = resolve(root, 'bun.lock');
const lockBefore = existsSync(lock) ? readFileSync(lock, 'utf8') : '';
git('fetch', '-q', 'origin');
git('reset', '-q', '--hard', 'origin/main');
// -fd, not -fdx: ignored files stay (node_modules, sandbox/mocks/, shots)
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
    execFileSync('git', ['-C', root, 'apply', '--whitespace=nowarn', applyPath], { stdio: 'inherit' });
    console.log(`${root}: applied ${applyPath}`);
  } catch {
    console.error(`mock:copy --apply: ${applyPath} did not apply; the copy is reset to origin/main`);
    process.exit(1);
  }
}
const mocks = resolve(root, 'sandbox/mocks');
const left = existsSync(mocks) ? readdirSync(mocks).filter((n) => n !== '.gitkeep') : [];
if (left.length)
  console.log(
    `sandbox/mocks/ still has ${left.length} file(s), kept: ${left.join(', ')}\n` +
      'Once a mockup is decided, delete its files from sandbox/mocks/ (MOCKUP-PROTOCOL.md §3).',
  );
