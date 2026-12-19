import { test } from 'node:test';
import assert from 'node:assert/strict';


const { editComing, editsLanded } = await import('../../src/editor/svelte/state/ui.svelte.js');

test('editsLanded waits for every edit on its way, also one started while it waits', async () => {
  const store = [];
  let release;
  const slow = new Promise((r) => (release = r));
  editComing(async () => {
    await slow;
    store.push('widget');
    editComing(async () => store.push('follow-up'));
  });
  let landed = false;
  const waiting = editsLanded().then(() => (landed = true));
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(landed, false);
  release();
  await waiting;
  assert.deepEqual(store, ['widget', 'follow-up']);
  await editsLanded();
});

test('a failed edit on its way doesn\'t block a save', async () => {
  const failed = editComing(async () => {
    throw new Error('render failed');
  });
  await editsLanded();
  await assert.rejects(failed, /render failed/);
});

