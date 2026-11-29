// docs/building-blocks.md is the editor's list of "for this job, use this component". It can't go
// stale: a component three or more editor files import is a building block and must be named
// there, and a component the file names must still exist. README points contributors to it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = (f) => readFileSync(f, 'utf8');
const DIR = 'src/editor/';
const SVELTE = DIR + 'svelte/';
const docs = read('docs/building-blocks.md');

// every .svelte / .js file under src/editor
const files = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? files(dir + e.name + '/')
      : /\.(svelte|js)$/.test(e.name)
        ? [[dir + e.name, read(dir + e.name)]]
        : [],
  );
const sources = files(DIR);
// a building block: a component that this many other editor files import
const SHARED = 3;
const importers = (name) =>
  sources.filter(([f, s]) => !f.endsWith('/' + name) && s.includes(`/${name}'`)).length;

test('every shared component (3+ importers) is named in docs/building-blocks.md', () => {
  const shared = readdirSync(SVELTE)
    .filter((f) => f.endsWith('.svelte') && importers(f) >= SHARED)
    .sort();
  assert.ok(shared.length >= 15, `found ${shared.length} shared components: the rule broke`);
  const missing = shared.filter((f) => !docs.includes(f));
  assert.deepEqual(
    missing,
    [],
    `not in docs/building-blocks.md: ${missing.join(', ')} (say which job it is the one component for, and a real call)`,
  );
});

test('every component the docs name exists', () => {
  const named = [...docs.matchAll(/`([A-Za-z][\w-]*\.svelte(?:\.js)?)`/g)].map((m) => m[1]);
  assert.ok(named.length >= 20, 'the docs name no components: the pattern broke');
  const gone = named.filter((f) => !readdirSync(SVELTE).includes(f));
  assert.deepEqual(gone, [], `named in docs/building-blocks.md but gone: ${gone.join(', ')}`);
});

test('the docs keep the rules, the in-progress list, and README links to them', () => {
  assert.match(docs, /Before writing markup for a job, look here/);
  assert.match(docs, /guard test/);
  assert.match(docs, /In progress: two systems still; do not add a new copy/);
  assert.match(read('README.md'), /\]\(docs\/building-blocks\.md\)/);
});
