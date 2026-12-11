// #92: the editor's components live in area folders under src/editor/svelte/. Nothing sits loose
// in that folder, every dialog is in dialogs/, and a generic control imports no editor area.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { SVELTE_DIR, svelteFiles } from './helpers/svelte-files.mjs';

const AREAS = ['content', 'sections', 'widgets', 'animations', 'theme', 'templates', 'site-settings', 'sources', 'dialogs'];
const rel = (p) => p.slice('src/editor/svelte/'.length);

test('no file sits directly in src/editor/svelte/', () => {
  const loose = readdirSync(SVELTE_DIR, { withFileTypes: true })
    .filter((e) => e.isFile() && e.name !== 'README.md')
    .map((e) => e.name);
  assert.deepEqual(loose, [], `move each into its area folder: ${loose.join(', ')}`);
});

test('every *Dialog.svelte is in dialogs/', () => {
  const stray = svelteFiles().map(rel).filter((f) => /Dialog\.svelte$/.test(f) && !f.startsWith('dialogs/'));
  assert.deepEqual(stray, []);
});

test('a control imports no editor area', () => {
  const bad = [];
  for (const p of svelteFiles().filter((p) => rel(p).startsWith('controls/'))) {
    const dir = join(SVELTE_DIR, rel(p), '..');
    for (const m of readFileSync(join(SVELTE_DIR, '..', '..', '..', p), 'utf8').matchAll(/from\s+'(\.\.?\/[^']+)'/g)) {
      const target = relative(SVELTE_DIR, join(dir, m[1])).split('\\').join('/');
      if (AREAS.includes(target.split('/')[0])) bad.push(`${rel(p)} imports ${m[1]}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('every area folder says in a README what belongs there', () => {
  const folders = readdirSync(SVELTE_DIR, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
  assert.ok(folders.length >= 13, `found ${folders.length} folders`);
  for (const f of folders) {
    const text = readFileSync(join(SVELTE_DIR, f, 'README.md'), 'utf8').trim();
    assert.ok(text && !text.includes('\n'), `${f}/README.md is one line`);
  }
});
