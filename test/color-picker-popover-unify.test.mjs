// One colour-picker popover. ColorSlot and Theme › Color's Custom open ColorPicker only
// through ColorPickerPopover: the 288px Popover, the optional head, and the undo hold live
// there and nowhere else.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { createStore } from '../src/editor/store.js';
import { bindColorHold } from '../src/editor/svelte/fields/color-picker-hold.js';
import { svelteNames } from './helpers/svelte-files.mjs';

const dir = new URL('../src/editor/svelte/', import.meta.url);
const read = (f) => readFileSync(new URL(f, dir), 'utf8');
const files = svelteNames().filter((f) => f.endsWith('.svelte'));
const code = (s) => s.replace(/<!--[\s\S]*?-->/g, '');
const pop = read('fields/ColorPickerPopover.svelte');

test('no file other than ColorPickerPopover opens ColorPicker in a Popover or renders it by hand', () => {
  assert.match(pop, /import ColorPicker from '(?:\.\/|\.\.\/(?:[\w-]+\/)*)ColorPicker\.svelte'/);
  assert.match(pop, /import Popover from '(?:\.\/|\.\.\/(?:[\w-]+\/)*)Popover\.svelte'/);
  const users = files.filter((f) => f !== 'fields/ColorPickerPopover.svelte' && /<ColorPicker[\s>]/.test(code(read(f))));
  assert.deepEqual(users, [], `hand-written ColorPicker: ${users.join(', ')}`);
  for (const f of files) {
    if (f === 'fields/ColorPickerPopover.svelte') continue;
    const s = code(read(f));
    const hasPicker = /import ColorPicker from '(?:\.\/|\.\.\/(?:[\w-]+\/)*)ColorPicker\.svelte'/.test(s);
    const hasPopover = /import Popover from '(?:\.\/|\.\.\/(?:[\w-]+\/)*)Popover\.svelte'/.test(s);
    assert.ok(!(hasPicker && hasPopover), `${f} imports ColorPicker and Popover`);
  }
  assert.match(code(read('fields/ColorSlot.svelte')), /<ColorPickerPopover\b/);
  assert.match(code(read('fields/ColorElement.svelte')), /<ColorPickerPopover\b/);
  const callers = files.filter(
    (f) => f !== 'fields/ColorPickerPopover.svelte' && /<ColorPickerPopover[\s>]/.test(code(read(f))),
  );
  assert.deepEqual(callers.sort(), ['fields/ColorElement.svelte', 'fields/ColorSlot.svelte']);
});

test('ColorSlot and ColorElement do not hold or release colour keys themselves', () => {
  for (const f of ['fields/ColorSlot.svelte', 'fields/ColorElement.svelte']) {
    const s = code(read(f));
    assert.doesNotMatch(s, /store\?\.hold|store\.hold\(/, f);
    assert.doesNotMatch(s, /store\?\.release|store\.release\(/, f);
  }
});

test('undo hold: open holds, close releases, a key switch while open releases then holds', () => {
  // the pop-up runs the hold (the behaviour below calls bindColorHold directly)
  assert.match(pop, /\$effect\(\(\) => bindColorHold\(live\?\.store, open, holdKey\)\)/);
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
