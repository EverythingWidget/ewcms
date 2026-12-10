// The palette slots' color picker: its maths (color-math.js), the slot card and the picker's
// markup (ColorSlot.svelte, ColorPicker.svelte), and that no native color input is left on them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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

const read = (f) => readFileSync(new URL(`../src/editor/svelte/${f}`, import.meta.url), 'utf8');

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

test('a slot is a card: swatch, name, hex or "Site color · #hex" / "Custom · #hex", droplet, reset; the popover is 288px', () => {
  const s = read('ColorSlot.svelte');
  assert.match(s, /class="color-slot__thumb"[\s\S]*?aria-haspopup="dialog"/);
  assert.match(s, /icon="droplet"/);
  assert.match(
    s,
    /follows === true \? `Site color · \$\{hex\}` : follows === false \? `Custom · \$\{hex\}` : hex/,
  );
  assert.doesNotMatch(s, /is-following|o-disabled/);

  // the reset arrow's and the dot's room are always kept
  assert.match(
    s,
    /\.color-slot__reset \{[^}]*width: var\(--size-control\);[^}]*height: var\(--size-control\);/,
  );
  assert.match(s, /\.color-slot__dot \{\s*@include unsaved-dot;\s*visibility: hidden;/);
  assert.match(s, /<ColorPickerPopover[\s\S]*?ignore=\{\[droplet\]\}/);
  assert.match(s, /holdKey=\{edit && `color:\$\{edit\}`\}/);
  assert.match(s, /value=\{hex\}[\s\S]*?onchange=\{onpick\}/);
  assert.doesNotMatch(s, /import ColorPicker from|import Popover from/);
  // an image card's sizes and surface
  assert.match(s, /\.color-slot \{[^}]*height: 64px;[^}]*background: var\(--field-bg\);/);
  assert.match(s, /\.color-slot__thumb \{[^}]*width: 64px;[^}]*height: 64px;/);
});

test('the picker: square, hue, four tabs, one 32px values row, no opacity, the last tab kept', () => {
  const p = read('ColorPicker.svelte');
  for (const t of ["['hex', 'Hex']", "['rgb', 'RGB']", "['hsl', 'HSL']", "['hsb', 'HSB']"])
    assert.ok(p.includes(t), t);
  assert.match(p, /onvalue=\{\(v\) => \(ui\.colorFormat = v\)\}/);
  assert.match(read('ui.svelte.js'), /colorFormat: 'hex'/);
  assert.match(
    p,
    /\.color-picker__vals \{\s*display: grid;\s*grid-template-columns: 32px minmax\(0, 1fr\);[^}]*height: var\(--size-control\);/,
  );
  // the eyedropper only where the browser has one; its 32px stay
  assert.match(p, /'EyeDropper' in window/);
  assert.match(p, /<span class="color-picker__eye" inert=\{!dropper\}/);
  assert.match(p, /\.color-picker__eye \{\s*display: block;\s*&\[inert\] \{\s*visibility: hidden;/);
  // slots are opaque #rrggbb: no opacity control, no hsl() written
  assert.doesNotMatch(p, /aria-label="Opacity"|alpha|\bhsb\[3\]/);
  assert.doesNotMatch(p, /onchange\([^)]*hsl/);
  assert.match(p, /const h = rgbToHex\(hsbToRgb\(next\)\);/);
});

test("no native color input is left; a role's custom colour uses ColorPickerPopover", () => {
  assert.doesNotMatch(read('PageStylePanel.svelte'), /type="color"/);
  const color = read('ColorElement.svelte');
  assert.doesNotMatch(color, /type="color"/);
  assert.match(color, /import ColorPickerPopover from '\.\/ColorPickerPopover\.svelte';/);
  assert.doesNotMatch(color, /import ColorPicker from |import Popover from /);
  assert.match(color, /<ColorPickerPopover[\s\S]*?open=\{!!custom\}/);
  assert.match(color, /label=\{customRow\?\.label \|\| 'Custom color'\}/);
  assert.match(color, /value=\{customHex \|\| customSwatch \|\| '#000000'\}/);
  assert.match(color, /onchange=\{\(v\) => pick\(custom\.spec, v\)\}/);
  assert.match(color, /holdKey=\{custom \? `color:\$\{THEME\}#\$\{rolePointer\(custom\.spec\)\}` : ''\}/);
  assert.match(color, /<Button[\s\S]*?label="Back"[\s\S]*?onclick=\{closeCustom\}/);
  assert.match(color, /<span class="color-element__pick-name">\{customRow\.label\}<\/span>/);
  // the custom hex on the label row, its #rrggbb room kept
  assert.match(
    color,
    /class=\{\['color-element__role-hex', hex && 'is-on'\]\}>\{hex \? longHex\(row\.shown\) : ''\}<\/span>/,
  );
  assert.match(color, /\.color-element__role-hex \{[^}]*min-width: 7\.5ch;[^}]*visibility: hidden;/);
  // hold / release live in ColorPickerPopover, not here
  assert.doesNotMatch(color, /store\?\.hold|store\?\.release|store\.hold|store\.release/);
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
  const slot = read('ColorSlot.svelte');
  assert.match(slot, /holdKey=\{edit && `color:\$\{edit\}`\}/);
  assert.doesNotMatch(slot, /live\.store\.hold|live\.store\.release|function show/);
  assert.match(slot, /onclose=\{\(\) => \(open = false\)\}/);
  assert.match(read('PageStylePanel.svelte'), /<ColorSlot\s+\{live\}/);
  assert.match(read('ColorElement.svelte'), /<ColorSlot\s+\{live\}/);
});

test('palette slots are named by position, not Slot N', () => {
  assert.deepEqual(
    [...PALETTE_SLOT_NAMES],
    ['Background end', 'Near background', 'Middle', 'Near text', 'Text end'],
  );
  assert.equal(PALETTE_SLOT_NAMES.length, 5);
  const page = read('PageStylePanel.svelte');
  const color = read('ColorElement.svelte');
  for (const src of [page, color]) {
    assert.match(src, /name=\{PALETTE_SLOT_NAMES\[i\]\}/);
    assert.doesNotMatch(src, /name="Slot |Slot \{slot\}/);
  }
  assert.match(color, /aria-label=\{PALETTE_SLOT_NAMES\[slot - 1\]\}/);
  assert.match(color, /title="\{PALETTE_SLOT_NAMES\[slot - 1\]\} · \{palette\[slot - 1\]\}"/);
  assert.doesNotMatch(PALETTE_SLOT_NAMES.join(' '), /accent|foreground/i);
  assert.doesNotMatch(page, /accent|foreground/i);
});
