// Editor-wide stacking is the --z-* tokens in styles/_tokens.scss. No other file in
// src/editor writes a z-index of 10 or more as a raw number (local 1–5 stacking inside
// a component stays as-is). overlay.js and preview-runtime.js read the overlay tokens
// through T (ui-tokens.js), the same way they read colours.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { sveltePath } from './helpers/svelte-files.mjs';

const read = (f) => readFileSync(f, 'utf8');

function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return files(p);
    return /\.(svelte|scss|js|mjs)$/.test(e.name) ? [p] : [];
  });
}

const TOKENS = 'src/editor/styles/_tokens.scss';
const Z = /z-index\s*:\s*(-?\d+)|zIndex\s*=\s*['"](-?\d+)/g;

test('editor-wide layers are the --z-* tokens, with today\'s values, in order', () => {
  const src = read(TOKENS);
  assert.match(src, /--z-toolbar:\s*20;/);
  assert.match(src, /--z-connector:\s*39;/);
  assert.match(src, /--z-popup:\s*40;/);
  assert.match(src, /--z-popover:\s*2147483000;/);
  assert.match(src, /--z-overlay:\s*2147483645;/);
  assert.match(src, /--z-overlay-box:\s*2147483646;/);
  const order = [...src.matchAll(/--z-[\w-]+:/g)].map((m) => m[0]);
  assert.deepEqual(order, [
    '--z-toolbar:',
    '--z-connector:',
    '--z-popup:',
    '--z-popover:',
    '--z-overlay:',
    '--z-overlay-box:',
  ]);
});

test('no z-index >= 10 is written as a raw number outside the token file', () => {
  const hits = [];
  for (const f of files('src/editor')) {
    if (f === TOKENS) continue;
    const src = read(f);
    for (const m of src.matchAll(Z)) {
      const n = Number(m[1] ?? m[2]);
      if (Math.abs(n) >= 10) hits.push(`${f}: ${m[0]}`);
    }
  }
  assert.deepEqual(hits, []);
});

test('the preview overlay reads --z-overlay and --z-overlay-box through T', () => {
  const overlay = read('src/editor/overlay.js');
  const runtime = read('src/editor/preview-runtime.js');
  assert.match(overlay, /z-index:\$\{T\.zOverlay\}/);
  assert.match(runtime, /z-index: \$\{T\.zOverlay\}/);
  assert.match(runtime, /z-index: \$\{T\.zOverlayBox\}/);
  assert.doesNotMatch(overlay, /2147483645|2147483646/);
  assert.doesNotMatch(runtime, /2147483645|2147483646/);
  const css = {
    'WidgetToolbar.svelte': '--z-toolbar',
    'SettingsPopup.svelte': '--z-popup',
    'PopupConnector.svelte': '--z-connector',
    'Popover.svelte': '--z-popover',
  };
  for (const [file, token] of Object.entries(css)) {
    const src = read(sveltePath(file));
    assert.match(src, new RegExp(`z-index:\\s*var\\(${token}\\)`));
  }
});
