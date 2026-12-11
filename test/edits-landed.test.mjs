// A save waits for edits on their way to the store (F103): Add widget waits for the preview to
// settle before it adds the widget, and a Ctrl+S pressed meanwhile used to find nothing to save.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';


const { editComing, editsLanded } = await import('../src/editor/svelte/state/ui.svelte.js');
const read = (f) => readFileSync(new URL(`../src/editor/${f}`, import.meta.url), 'utf8');

test('editsLanded waits for every edit on its way, also one started while it waits', async () => {
  const store = [];
  let release;
  const slow = new Promise((r) => (release = r));
  editComing(async () => {
    await slow;
    store.push('widget');
    editComing(async () => store.push('follow-up')); // started by the first
  });
  let landed = false;
  const waiting = editsLanded().then(() => (landed = true));
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(landed, false); // the widget isn't in yet: the save waits
  release();
  await waiting;
  assert.deepEqual(store, ['widget', 'follow-up']);
  await editsLanded(); // nothing coming: at once
});

test('a failed edit on its way doesn\'t block a save', async () => {
  const failed = editComing(async () => {
    throw new Error('render failed');
  });
  await editsLanded();
  await assert.rejects(failed, /render failed/);
});

test('Add widget is an edit on its way, so a save waits for it (F103)', () => {
  // (a save waits for edits on their way: save-flow.test.mjs)
  const panel = read('svelte/content/ContentPanel.svelte');
  assert.match(
    panel,
    /const addTo = \(at, type\) =>\s*editComing\(async \(\) => \{\s*await hooks\.settled\(\);\s*selectWidgets\(\[addWidget\(/,
  );
});


test('G17: Add widget closes the picker and focuses the preview, so Enter edits the new widget', () => {
  const dialog = read('svelte/dialogs/WidgetsDialog.svelte');
  assert.match(dialog, /closeDialog\('widgets'\)/);
  assert.doesNotMatch(dialog, /widgets-search/);
  const panel = read('svelte/content/ContentPanel.svelte');
  assert.match(panel, /bridge\?\.doc\?\.defaultView\?\.focus\(\)/);
});
