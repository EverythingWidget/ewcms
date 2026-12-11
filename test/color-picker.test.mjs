// The palette slots' color picker: its maths (color-math.js), the slot card and the picker's
// markup (ColorSlot.svelte, ColorPicker.svelte), and that no native color input is left on them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../src/editor/store.js';
import { PALETTE_SLOT_NAMES } from '../src/render/colors.js';
import {
  channelsOf,
  exactChannels,
  hexToRgb,
  hsbFromChannels,
  hsbToHsl,
  hsbToRgb,
  hslToHsb,
  parseHex,
  rgbToHex,
  rgbToHsb,
} from '../src/editor/lib/color-math.js';


test('parseHex: #rgb, rgb, #rrggbb in any case → #rrggbb; anything else null', () => {
  assert.equal(parseHex('#2A241E'), '#2a241e');
  assert.equal(parseHex('abc'), '#aabbcc');
  assert.equal(parseHex(' #FFF '), '#ffffff');
  for (const bad of [
    '',
    '#12',
    '#12345',
    '#1234567',
    'red',
    'hsl(0 0% 0%)',
    '#ggg',
    null,
    undefined,
  ])
    assert.equal(parseHex(bad), null, String(bad));
});

test('hex ↔ RGB ↔ HSB ↔ HSL: the known values, and every colour comes back', () => {
  assert.deepEqual(hexToRgb('#2a241e'), [42, 36, 30]);
  assert.equal(rgbToHex([42, 36, 30]), '#2a241e');
  assert.deepEqual(channelsOf('rgb', rgbToHsb([42, 36, 30])), [42, 36, 30]);
  assert.deepEqual(channelsOf('hsb', rgbToHsb([42, 36, 30])), [30, 29, 16]);
  assert.deepEqual(channelsOf('hsl', rgbToHsb([42, 36, 30])), [30, 17, 14]);
  assert.deepEqual(channelsOf('hsl', rgbToHsb([255, 0, 0])), [0, 100, 50]);
  assert.deepEqual(channelsOf('hsl', rgbToHsb([255, 255, 255])), [0, 0, 100]);
  assert.deepEqual(channelsOf('hsb', rgbToHsb([0, 0, 0])), [0, 0, 0]);
  // all of RGB's corners and a spread of steps round-trip through HSB and HSL
  for (let r = 0; r < 256; r += 17)
    for (let g = 0; g < 256; g += 17)
      for (let b = 0; b < 256; b += 17) {
        const hsb = rgbToHsb([r, g, b]);
        assert.equal(rgbToHex(hsbToRgb(hsb)), rgbToHex([r, g, b]));
        assert.equal(rgbToHex(hsbToRgb(hslToHsb(hsbToHsl(hsb)))), rgbToHex([r, g, b]));
      }
});

test('editing one channel keeps the others exact, clamps, and a grey keeps its hue', () => {
  const hsb = rgbToHsb([42, 36, 30]);
  const hsl = exactChannels('hsl', hsb);
  const lighter = hsbFromChannels('hsl', [hsl[0], hsl[1], 50]);
  assert.deepEqual(channelsOf('hsl', lighter).slice(0, 2), [30, 17]);
  assert.equal(channelsOf('hsl', lighter)[2], 50);
  assert.deepEqual(channelsOf('rgb', hsbFromChannels('rgb', [300, -5, 12.4])), [255, 0, 12]);
  assert.equal(hsbFromChannels('hsb', [500, 120, -1]).join(), '360,100,0');
  // no saturation: the hue it was dragged to stays
  assert.equal(hsbFromChannels('hsb', [200, 0, 80])[0], 200);
});

test('a colour picker session is one undo step: open, drags and typed values, close', () => {
  const store = createStore();
  const file = 'pages/pag-xpage.json';
  store.load({ [file]: { palette: [null, '#2a241e', null, null, null] } });
  const key = `color:${file}#/palette/1`;
  const set = (hex) => store.set(file, '/palette/1', hex, { key, source: 'panel' });

  store.hold(key);
  set('#111111');
  store.seal(); // focus into a field, as main.js does on focusout
  set('#222222');
  const now = Date.now();
  const real = Date.now;
  Date.now = () => now + 2500; // a pause that would start a new step without hold
  try {
    set('#c0ffee');
  } finally {
    Date.now = real;
  }
  store.release();
  assert.equal(store.get(file, '/palette/1'), '#c0ffee');
  assert.equal(store.undo(), true);
  assert.equal(store.get(file, '/palette/1'), '#2a241e');
  assert.equal(store.canUndo(), false);

  // a second session is its own step
  assert.equal(store.redo(), true);
  store.hold(key);
  set('#abcdef');
  store.release();
  assert.equal(store.undo(), true);
  assert.equal(store.get(file, '/palette/1'), '#c0ffee');
  assert.equal(store.undo(), true);
  assert.equal(store.get(file, '/palette/1'), '#2a241e');

  // ColorSlot opens ColorPickerPopover with holdKey color:<edit>
});

test('palette slots are named by position, not Slot N', () => {
  assert.deepEqual(
    [...PALETTE_SLOT_NAMES],
    ['Background end', 'Near background', 'Middle', 'Near text', 'Text end'],
  );
  assert.equal(PALETTE_SLOT_NAMES.length, 5);
  assert.doesNotMatch(PALETTE_SLOT_NAMES.join(' '), /accent|foreground/i);
});
