import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { gitOrThrow } from './ticket-git.mjs';

const lintableExtensions = ['.js', '.mjs', '.cjs', '.svelte'];
const styleRoots = ['src/', 'default-site/', 'sandbox/'];
const browserTest = /\.browser\.test\.mjs$/;
const fastTest = /^test\/.*\.test\.mjs$/;

function lines(output) {
  return output.split('\n').map((line) => line.trim().replaceAll('\\', '/')).filter(Boolean);
}

export function listChangedFiles({ cwd = process.cwd(), staged = false } = {}) {
  const names = staged
    ? lines(gitOrThrow(cwd, ['diff', '--cached', '--name-only']))
    : [...lines(gitOrThrow(cwd, ['diff', '--name-only', 'HEAD'])), ...lines(gitOrThrow(cwd, ['ls-files', '--others', '--exclude-standard']))];
  return [...new Set(names)].filter((name) => existsSync(path.join(cwd, name)));
}

function listTestFiles(cwd) {
  const root = path.join(cwd, 'test');
  if (!existsSync(root)) return [];
  return readdirSync(root, { recursive: true })
    .map((name) => path.posix.join('test', String(name).replaceAll('\\', '/')))
    .filter((name) => fastTest.test(name) && !browserTest.test(name));
}

export function partitionChangedFiles(files, { testFiles = [] } = {}) {
  const eslint = files.filter((file) => lintableExtensions.includes(path.posix.extname(file)));
  const stylelint = files.filter((file) => ['.scss', '.svelte'].includes(path.posix.extname(file)) && styleRoots.some((root) => file.startsWith(root)));
  const svelteAutofixer = files.filter((file) => file.endsWith('.svelte') || file.endsWith('.svelte.js'));
  const tests = new Set(files.filter((file) => fastTest.test(file) && !browserTest.test(file)));
  for (const file of files) {
    if (!file.startsWith('src/') && !file.startsWith('scripts/')) continue;
    const base = path.posix.basename(file, path.posix.extname(file));
    for (const testFile of testFiles) if (path.posix.basename(testFile) === base + '.test.mjs') tests.add(testFile);
  }
  return { eslint, stylelint, svelteAutofixer, tests: [...tests] };
}

function runBun(cwd, args) {
  const result = spawnSync(process.execPath, args, { cwd, stdio: 'inherit' });
  return result.status === 0;
}

export function checkChanged({ cwd = process.cwd(), staged = false, run = runBun, log = () => {} } = {}) {
  const files = listChangedFiles({ cwd, staged });
  const targets = partitionChangedFiles(files, { testFiles: listTestFiles(cwd) });
  const checks = [
    ['eslint', targets.eslint, ['x', '--bun', 'eslint']],
    ['stylelint', targets.stylelint, ['x', '--bun', 'stylelint']],
    ['svelte-autofixer', targets.svelteAutofixer, ['scripts/svelte-autofixer.mjs']],
    ['bun test', targets.tests, ['test']],
  ].filter(([, paths]) => paths.length > 0);
  if (checks.length === 0) {
    log('check:changed: no checkable files changed');
    return { ok: true, ran: [] };
  }
  const ran = [];
  for (const [name, paths, args] of checks) {
    log('check:changed: ' + name + ' (' + paths.length + ' files)');
    ran.push(name);
    const runnablePaths = name === 'bun test' ? paths.map((file) => './' + file) : paths;
    if (!run(cwd, [...args, ...runnablePaths])) {
      log('check:changed: ' + name + ' failed');
      return { ok: false, failed: name, ran };
    }
  }
  log('check:changed: passed ' + ran.join(', '));
  return { ok: true, ran };
}

if (import.meta.main) {
  const result = checkChanged({ staged: process.argv.includes('--staged'), log: (line) => console.log(line) });
  process.exit(result.ok ? 0 : 1);
}
