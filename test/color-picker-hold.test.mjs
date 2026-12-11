// The colour picker's undo hold (fields/color-picker-hold.js): opening holds the colour's undo
// steps together, closing releases, a key switch while open releases then holds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../src/editor/store.js';
import { bindColorHold } from '../src/editor/svelte/fields/color-picker-hold.js';

test('undo hold: open holds, close releases, a key switch while open releases then holds', () => {
  const store = createStore();
  const file = 'pages/pag-xpage.json';
  store.load({ [file]: { palette: ['#aaaaaa', '#bbbbbb'] } });
  const set = (i, hex, key) => store.set(file, `/palette/${i}`, hex, { key, source: 'panel' });

  const keyA = 'color:a';
  const keyB = 'color:b';
  let clean = bindColorHold(store, true, keyA);
  set(0, '#111111', keyA);
  store.seal();
  set(0, '#222222', keyA);
  clean(); // close → release
  assert.equal(store.get(file, '/palette/0'), '#222222');
  assert.equal(store.undo(), true);
  assert.equal(store.get(file, '/palette/0'), '#aaaaaa');
  assert.equal(store.canUndo(), false);

  // reopen A, then switch to B while open: cleanup releases A, new hold is B
  assert.equal(store.redo(), true);
  clean = bindColorHold(store, true, keyA);
  set(0, '#333333', keyA);
  clean();
  clean = bindColorHold(store, true, keyB);
  set(1, '#444444', keyB);
  store.seal();
  set(1, '#555555', keyB);
  clean();
  assert.equal(store.get(file, '/palette/1'), '#555555');
  assert.equal(store.undo(), true);
  assert.equal(store.get(file, '/palette/1'), '#bbbbbb'); // B's session only
  assert.equal(store.get(file, '/palette/0'), '#333333'); // A's session still one step
  assert.equal(store.undo(), true);
  assert.equal(store.get(file, '/palette/0'), '#222222');

  // closed, or open with no key: no hold, so a seal between two sets of the same key makes
  // two undo steps (held, the same two sets are one step)
  for (const [open, key] of [
    [false, keyA],
    [true, ''],
  ]) {
    const done = bindColorHold(store, open, key);
    set(1, '#666666', keyB);
    store.seal();
    set(1, '#777777', keyB);
    done();
    assert.equal(store.get(file, '/palette/1'), '#777777');
    assert.equal(store.undo(), true);
    assert.equal(store.get(file, '/palette/1'), '#666666', `open=${open} key='${key}': sealed set`);
    assert.equal(store.undo(), true);
    assert.equal(store.get(file, '/palette/1'), '#bbbbbb', `open=${open} key='${key}': first set`);
  }
});
