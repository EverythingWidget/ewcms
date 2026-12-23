import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { SVELTE_DIR, svelteFiles } from '../helpers/svelte-files.mjs';

const AREAS = ['content', 'sections', 'widgets', 'animations', 'theme', 'templates', 'site-settings', 'sources', 'dialogs'];
const rel = (p) => p.slice('src/editor/svelte/'.length);
const EDITOR_DIR = join(SVELTE_DIR, '..');
const ROOT_KEEP = [
  'areas.js',
  'draft-copy.js',
  'index.html',
  'keep-unsaved.js',
  'keys.js',
  'main.js',
  'save-flow.js',
  'site-widgets.js',
  'store.js',
  'target-nav.js',
  'theme-vars.js',
  'ui-tokens.js',
];

test('src/editor root keeps only boot and app-wide controllers', () => {
  const loose = readdirSync(EDITOR_DIR, { withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => e.name)
    .sort();
  assert.deepEqual(loose, ROOT_KEEP);
});

test('overlay and preview folders hold the canvas and iframe files', () => {
  const overlay = readdirSync(join(EDITOR_DIR, 'overlay')).sort();
  const preview = readdirSync(join(EDITOR_DIR, 'preview')).sort();
  assert.ok(overlay.includes('overlay.js'));
  assert.ok(preview.includes('preview-runtime.js'));
  assert.deepEqual(
    overlay.filter((f) => f.startsWith('preview-')),
    [],
  );
  assert.deepEqual(
    preview.filter((f) => f.startsWith('overlay')),
    [],
  );
});

test('no file sits directly in src/editor/svelte/', () => {
  const loose = readdirSync(SVELTE_DIR, { withFileTypes: true })
    .filter((e) => e.isFile())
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
