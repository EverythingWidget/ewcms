// List step 9: item style (a template's "style", src/widgets/list/item-style.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { onGrid, template } from '../scripts/grid-helper.mjs';
import { checkContent } from '../src/render/validate.js';
import {
  PRESET_STYLES,
  STYLE_KEYS,
  styleMarkup,
} from '../src/widgets/list/item-style.js';

const T = 'templates/tpl-ab12.json';
const tpl = (style) =>
  template({
    name: 'People card',
    basedOn: 'preset:card',
    ...(style === undefined ? {} : { style }),
    widgets: onGrid([
      { type: 'text', role: 'title', body: [{ style: 'heading', text: [{ property: 'title' }] }] },
    ]),
  });

test('the keys and their values: sizes on the 4px grid, Fill / Fit, Border as a ring', () => {
  assert.deepEqual(Object.keys(STYLE_KEYS), [
    'imageRatio',
    'imageFit',
    'imagePlacement',
    'radius',
    'border',
    'shadow',
    'padding',
    'spacing',
    'textOverImage',
    'hoverEffect',
    'titleSize',
    'textBody',
    'align',
  ]);
  assert.deepEqual(STYLE_KEYS.titleSize, ['s', 'm', 'l']);
  assert.deepEqual(STYLE_KEYS.imagePlacement, ['above', 'beside']);
  assert.deepEqual(STYLE_KEYS.textBody, ['lines', 'prose']);
  for (const k of ['radius', 'padding', 'spacing'])
    assert.ok(
      STYLE_KEYS[k].every((n) => n % 4 === 0),
      k,
    );
  assert.deepEqual(STYLE_KEYS.imageFit, ['fill', 'fit']);
  assert.deepEqual(STYLE_KEYS.border, ['none', 'line', 'strong', 'bottom']);
  assert.deepEqual(STYLE_KEYS.textOverImage, ['none', 'bottom']);
});

test('the validator: a valid style passes, a wrong key or value is named, "theme" is never a value', () => {
  assert.deepEqual(checkContent(T, tpl({ radius: 8, border: 'line', shadow: 's' })), []);
  assert.deepEqual(checkContent(T, tpl({})), []);
  const msg = (s) => checkContent(T, tpl(s)).join('; ');
  assert.match(msg({ radius: 6 }), /style\.radius must be one of 0, 4, 8, 12, 16, 24/);
  assert.match(msg({ ring: 'line' }), /style\.ring is not an item style key/);
  assert.match(msg({ gap: 8 }), /style\.gap is not an item style key/);
  // the other keys' "none" stays (an item's fill is not a style key: theme.json's Background)
  assert.deepEqual(checkContent(T, tpl({ border: 'none', shadow: 'none' })), []);
  assert.equal(STYLE_KEYS.hoverBackground, undefined);
  for (const [id, st] of Object.entries(PRESET_STYLES)) {
    assert.equal(st.background, undefined, id);
    assert.equal(st.hoverBackground, undefined, id);
  }
  assert.doesNotMatch(styleMarkup({ background: 'surface', hoverBackground: 'surface-2' }).vars, /--item-bg/);
});

test('Title size: Large is never smaller than Medium, nor Medium than Small, at any width', () => {
  const size = (k, vw) => {
    const [, min, v, max] = /clamp\((\d+)px, ([\d.]+)vw, (\d+)px\)/.exec(
      styleMarkup({ titleSize: k }).vars,
    );
    return Math.min(+max, Math.max(+min, (+v * vw) / 100));
  };
  for (let vw = 240; vw <= 3840; vw += 4) {
    assert.ok(size('l', vw) >= size('m', vw), `l < m at ${vw}px`);
    assert.ok(size('m', vw) >= size('s', vw), `m < s at ${vw}px`);
  }
});
