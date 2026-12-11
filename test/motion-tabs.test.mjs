// The areas (no top tabs), a page's Sections | Page motion | Style | Settings, and the site's default animation timing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkContent } from '../src/render/validate.js';
import { DEFAULT_TIMING, defaultsProblems } from '../src/render/layout/motion.js';

const anims = JSON.parse(
  readFileSync(new URL('../default-site/content/animations.json', import.meta.url)),
);

test('defaults: duration, delay, ease, all optional', () => {
  assert.deepEqual(Object.keys(DEFAULT_TIMING), ['duration', 'delay', 'ease']);
  assert.deepEqual(defaultsProblems(undefined), []);
  assert.deepEqual(defaultsProblems({}), []);
  assert.deepEqual(defaultsProblems({ duration: 0.6, delay: 0, ease: 'power2.out' }), []);
  assert.equal(defaultsProblems({ duration: -1 }).length, 1);
  assert.equal(defaultsProblems({ duration: '0.6' }).length, 1);
  assert.equal(defaultsProblems({ ease: '' }).length, 1);
  assert.equal(defaultsProblems({ stagger: 0.1 }).length, 1);
  assert.equal(defaultsProblems([]).length, 1);
});

test('animations.json: with or without defaults it is valid', () => {
  assert.deepEqual(checkContent('animations.json', anims), []);
  const withDefaults = { ...anims, defaults: { duration: 0.6, delay: 0, ease: 'power2.out' } };
  assert.deepEqual(checkContent('animations.json', withDefaults), []);
  const bad = { ...anims, defaults: { duration: 'slow' } };
  assert.match(checkContent('animations.json', bad).join('\n'), /defaults\.duration/);
});

test('browse is visitor clicks, edit arranges, and ui.mode has one writer', async () => {
  const { ui, previewClicks, setMode } = await import('../src/editor/svelte/state/ui.svelte.js');
  setMode('browse');
  assert.equal(previewClicks(), 'visitor');
  // edit always arranges (an element's motion opens from the Sections tree, not a click)
  setMode('edit');
  assert.equal(previewClicks(), 'arrange');
  setMode('browse');
  assert.equal(ui.mode, 'browse');
  // ui.mode is written only through setMode (ui.svelte.js); setPanel routes another
  // panel than Pages through setMode('browse'); never a second flag beside it
});

