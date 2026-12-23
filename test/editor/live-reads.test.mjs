import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../../src/editor/store.js';
import { schemaFor } from '../../src/editor/svelte/sources/source-items.js';
import { fileURLToPath } from 'node:url';

const { createLive } = await import('../../src/editor/svelte/state/live.svelte.js');

const PEOPLE = 'sources/people.json';
const load = () => {
  const store = createStore();
  store.load({
    [PEOPLE]: { version: 1, kind: 'source', items: [{ id: 'a', name: 'Noor' }] },
    'sources/places.json': { version: 1, kind: 'source', items: [] },
  });
  return { store, live: createLive(store) };
};

test('live.sources, live.schema, live.loaded and live.read follow the store', () => {
  const empty = createLive(createStore());
  assert.equal(empty.loaded, false);
  const { store, live } = load();
  assert.equal(live.loaded, true);
  assert.deepEqual(live.sources, ['people', 'places']);
  assert.deepEqual(live.schema(PEOPLE), schemaFor(store, PEOPLE));
  assert.equal(
    live.read((s) => s.current[PEOPLE].items.length),
    1,
  );
  store.set('sources/things.json', '', { version: 1, kind: 'source', items: [] });
  assert.deepEqual(live.sources, ['people', 'places', 'things']);
  store.set(PEOPLE, '/items/0/age', 30);
  assert.deepEqual(live.schema(PEOPLE), schemaFor(store, PEOPLE));
});

test('only live.svelte.js reads the change counter: no live.version anywhere else', async () => {
  const { readFileSync, readdirSync, existsSync } = await import('node:fs');
  const { execFileSync } = await import('node:child_process');
  const { join, resolve } = await import('node:path');
  const root = resolve(fileURLToPath(new URL('../..', import.meta.url)));
  const DIRS = ['src', 'default-site'];
  const code = (f) => /\.(svelte|js|mjs)$/.test(f);
  function tracked() {
    try {
      const top = execFileSync('git', ['rev-parse', '--show-toplevel'], {
        cwd: root,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim();
      if (resolve(top) !== root) return null;
      return execFileSync('git', ['ls-files', ...DIRS], { cwd: root, encoding: 'utf8' })
        .split('\n')
        .filter(code)
        .map((f) => join(root, f));
    } catch {
      return null;
    }
  }
  const SKIP = new Set([join(root, 'src/editor/sandbox/mocks')]);
  const walk = (dir) =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const f = join(dir, e.name);
      if (e.isDirectory())
        return e.name === 'node_modules' || e.name.startsWith('.') || SKIP.has(f) ? [] : walk(f);
      return code(e.name) ? [f] : [];
    });
  const files =
    tracked() ??
    DIRS.map((d) => join(root, d))
      .filter((d) => existsSync(d))
      .flatMap(walk);
  const live = join(root, 'src/editor/svelte/state/live.svelte.js');
  assert.ok(files.includes(live));
  const readers = files.filter(
    (f) => f !== live && /\blive\??\.version\b/.test(readFileSync(f, 'utf8')),
  );
  assert.deepEqual(readers, []);
  assert.equal('version' in createLive(createStore()), false);
});
