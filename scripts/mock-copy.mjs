/**
 * A working copy of origin/main on your own computer, for mocks (sandbox/MOCKUP-PROTOCOL.md §1):
 *
 *   bun run mock:copy -- <dir>          make <dir> from origin/main (git archive), or refresh it
 *                                       when origin/main moved; writes <dir>/.mock-base (the hash)
 *   bun run mock:copy -- <dir> --check  say whether origin/main moved since <dir> was made
 *   (add --fetch to fetch origin first)
 *
 * One copy through all feedback rounds: refreshing replaces the tracked files in place and
 * keeps node_modules, sandbox/mocks/ and anything else local. Plain Node + git, no shell.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const check = args.includes('--check');
const dir = args.find((a) => !a.startsWith('--'));
if (!dir) {
  console.error('usage: bun run mock:copy -- <dir> [--check] [--fetch]');
  process.exit(1);
}
const root = resolve(dir);
const baseFile = resolve(root, '.mock-base');
const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim();
if (args.includes('--fetch')) git('fetch', '-q', 'origin');
const main = git('rev-parse', 'origin/main');
const base = existsSync(baseFile) ? readFileSync(baseFile, 'utf8').trim() : '';

if (check) {
  if (!base) console.log(`${root}: no .mock-base (make it with bun run mock:copy -- ${dir})`);
  else if (base === main) console.log(`up to date: origin/main is ${main.slice(0, 7)}`);
  else
    console.log(
      `origin/main moved: ${base.slice(0, 7)} → ${main.slice(0, 7)} (refresh: bun run mock:copy -- ${dir})`,
    );
  process.exit(base === main ? 0 : 1);
}

if (base === main && existsSync(resolve(root, 'package.json'))) {
  console.log(`${root}: up to date (origin/main ${main.slice(0, 7)}), kept`);
  process.exit(0);
}
mkdirSync(root, { recursive: true });
const tar = execFileSync('git', ['archive', '--format=tar', main], { maxBuffer: 1 << 30 });
execFileSync('tar', ['-x', '-C', root], { input: tar });
writeFileSync(baseFile, `${main}\n`);
console.log(
  `${root}: ${base ? `refreshed ${base.slice(0, 7)} →` : 'made from'} origin/main ${main.slice(0, 7)}` +
    (existsSync(resolve(root, 'node_modules'))
      ? ' (node_modules kept)'
      : ' (run bun install there)'),
);
