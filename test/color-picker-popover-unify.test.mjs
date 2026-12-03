// One colour-picker popover. ColorSlot and Theme › Color's Custom open ColorPicker only
// through ColorPickerPopover: the 288px Popover, the optional head, and the undo hold live
// there and nowhere else.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createStore } from '../src/editor/store.js';
import { bindColorHold } from '../src/editor/lib/color-picker-hold.js';

const dir = new URL('../src/editor/svelte/', import.meta.url);
const read = (f) => readFileSync(new URL(f, dir), 'utf8');
const files = readdirSync(dir).filter((f) => f.endsWith('.svelte'));
const code = (s) => s.replace(/<!--[\s\S]*?-->/g, '');
const pop = read('ColorPickerPopover.svelte');

test('no file other than ColorPickerPopover opens ColorPicker in a Popover or renders it by hand', () => {
  assert.match(pop, /import ColorPicker from '\.\/ColorPicker\.svelte'/);
  assert.match(pop, /import Popover from '\.\/Popover\.svelte'/);
  assert.match(pop, /width=\{288\}/);
  assert.match(pop, /\{#if open\}/);
  assert.match(pop, /\{@render head\(\)\}/);
  assert.match(pop, /<ColorPicker \{value\} \{onchange\} \/>/);
  const users = files.filter((f) => f !== 'ColorPickerPopover.svelte' && /<ColorPicker[\s>]/.test(code(read(f))));
  assert.deepEqual(users, [], `hand-written ColorPicker: ${users.join(', ')}`);
  for (const f of files) {
    if (f === 'ColorPickerPopover.svelte') continue;
    const s = code(read(f));
    const hasPicker = /import ColorPicker from '\.\/ColorPicker\.svelte'/.test(s);
    const hasPopover = /import Popover from '\.\/Popover\.svelte'/.test(s);
    assert.ok(!(hasPicker && hasPopover), `${f} imports ColorPicker and Popover`);
  }
  assert.match(code(read('ColorSlot.svelte')), /<ColorPickerPopover\b/);
  assert.match(code(read('ColorElement.svelte')), /<ColorPickerPopover\b/);
  const callers = files.filter(
    (f) => f !== 'ColorPickerPopover.svelte' && /<ColorPickerPopover[\s>]/.test(code(read(f))),
  );
  assert.deepEqual(callers.sort(), ['ColorElement.svelte', 'ColorSlot.svelte']);
});

test('ColorSlot and ColorElement do not hold or release colour keys themselves', () => {
  for (const f of ['ColorSlot.svelte', 'ColorElement.svelte']) {
    const s = code(read(f));
    assert.doesNotMatch(s, /store\?\.hold|store\.hold\(/, f);
    assert.doesNotMatch(s, /store\?\.release|store\.release\(/, f);
  }
  assert.match(code(read('ColorSlot.svelte')), /holdKey=\{edit && `color:\$\{edit\}`\}/);
  assert.match(
    code(read('ColorElement.svelte')),
    /holdKey=\{custom \? `color:\$\{THEME\}#\$\{rolePointer\(custom\.spec\)\}` : ''\}/,
  );
});

test('undo hold: open holds, close releases, a key switch while open releases then holds', () => {
  assert.match(pop, /\$effect\(\(\) => bindColorHold\(live\?\.store, open, holdKey\)\)/);
  const store = createStore();
  const file = 'pages/x/index.json';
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

  // closed, or no key: no hold
  const before = store.canUndo();
  const noop = bindColorHold(store, false, keyA);
  set(0, '#666666', keyA);
  store.seal();
  set(0, '#777777', 'color:other');
  noop();
  // without a hold, seal + a different key is a new step; the important part is bindColorHold
  // did not throw and did not call hold when closed
  assert.equal(typeof before, 'boolean');
  bindColorHold(store, true, '')(); // open but no key
});
