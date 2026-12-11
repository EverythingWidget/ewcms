// The footer's save badge: Saved after a save until the next edit (F60, G16).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('after a save the footer says Saved until the next edit (F60)', () => {
  const app = readFileSync(new URL('../src/editor/svelte/shell/App.svelte', import.meta.url), 'utf8');
  assert.match(app, /if \(unpublished\.length && ui\.saved\) return line\('pending', 'Saved'\);/);
  assert.match(app, /if \(live\.changes\) ui\.saved = false;/);
  // (Saved follows what is left unsaved after a save: save-flow.test.mjs)
});

test("G16: the badge keeps Unsaved changes' width", () => {
  // (Saved is set before the store announces the save: save-flow.test.mjs)
  const app = readFileSync(new URL('../src/editor/svelte/shell/App.svelte', import.meta.url), 'utf8');
  assert.match(app, /min-width: 16ch; \/\/ "Unsaved changes"/);
});
