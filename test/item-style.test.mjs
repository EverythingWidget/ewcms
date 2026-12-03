// List step 9: item style (a template's "style", src/widgets/list/item-style.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GRID_STYLE_KEYS, gridStyle } from '../src/widgets/list/item-grid.js';
import { onGrid, template } from '../scripts/grid-helper.mjs';
import fs from 'node:fs';
import * as sass from 'sass';
import { loadContent } from '../src/cli/content.mjs';
import { checkContent, contentWarnings } from '../src/render/validate.js';
import { cloneTemplate } from '../src/widgets/list/presets.js';
import {
  PRESET_STYLES,
  STYLE_KEYS,
  presetStyle,
  styleMarkup,
  styleProblems,
} from '../src/widgets/list/item-style.js';
import { WIDGET_TYPES } from '../src/widgets/index.js';
import { SITE_A } from './fixtures/index.mjs';

const base = loadContent(SITE_A);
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
const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('the keys and their values: sizes on the 4px grid, Fill / Fit, Border as a ring', () => {
  assert.deepEqual(Object.keys(STYLE_KEYS), [
    'photoRatio',
    'photoFit',
    'photoPlacement',
    'radius',
    'border',
    'shadow',
    'padding',
    'spacing',
    'textOverPhoto',
    'hoverEffect',
    'titleSize',
    'textBody',
    'align',
  ]);
  assert.deepEqual(STYLE_KEYS.titleSize, ['s', 'm', 'l']);
  assert.deepEqual(STYLE_KEYS.photoPlacement, ['above', 'beside']);
  assert.deepEqual(STYLE_KEYS.textBody, ['lines', 'prose']);
  for (const k of ['radius', 'padding', 'spacing'])
    assert.ok(
      STYLE_KEYS[k].every((n) => n % 4 === 0),
      k,
    );
  assert.deepEqual(STYLE_KEYS.photoFit, ['fill', 'fit']);
  assert.deepEqual(STYLE_KEYS.border, ['none', 'line', 'strong', 'bottom']);
  assert.deepEqual(STYLE_KEYS.textOverPhoto, ['none', 'bottom']);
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
  // the keys the template grid took over (a preset keeps them): each names what replaced it,
  // a warning (old content still loads), not a problem; the render ignores them
  const warned = (s) => (checkContent(T, tpl(s)), contentWarnings().join('; '));
  assert.equal(msg({ photoFit: 'cover' }), '');
  assert.match(warned({ photoFit: 'cover' }), /"style\.photoFit" is gone: the photo widget's own fit/);
  for (const k of GRID_STYLE_KEYS) {
    assert.equal(msg({ [k]: 0 }), '', k);
    assert.match(warned({ [k]: 0 }), new RegExp(`"style\\.${k}" is gone: `));
  }
  assert.match(msg({ border: 'theme' }), /style\.border must be one of/);
  assert.match(msg('big'), /"style" must be an object/);
  assert.deepEqual(styleProblems(undefined), []);
});

test('markup: overrides as --item-* on the item, the rest as li--<style> classes', () => {
  const m = styleMarkup({
    photoRatio: '3/2',
    photoFit: 'fit',
    radius: 8,
    border: 'bottom',
    shadow: 'm',
    padding: 16,
    spacing: 4,
    textOverPhoto: 'bottom',
    hoverEffect: 'lift',
    align: 'center',
  });
  assert.equal(
    m.vars,
    '--item-photo-ratio:3 / 2;--item-photo-fit:contain;--item-radius:8px;--item-border:inset 0 -1px 0 var(--color-line);--item-shadow:var(--item-shadow-m);--item-pad:16px;--item-gap:4px',
  );
  assert.deepEqual(m.cls, [
    'li--border-bottom',
    'li--over-bottom',
    'li--hover-lift',
    'li--align-center',
  ]);
  // nothing set: the theme's (no vars, no classes); a broken value is dropped
  assert.deepEqual(styleMarkup(undefined), { cls: [], vars: '' });
  assert.deepEqual(styleMarkup({ radius: 7, foo: 1 }), { cls: [], vars: '' });
  // border is an inset box-shadow, listed with the shadow (no layout shift)
  assert.match(styleMarkup({ border: 'line' }).vars, /--item-border:inset 0 0 0 1px var\(--color-line\)/);
});

test('presets are style values; Duplicate writes them out; a template copy keeps its own', () => {
  assert.deepEqual(Object.keys(PRESET_STYLES), [
    'preset:card',
    'preset:plain',
    'preset:panel',
    'preset:row',
    'preset:photo',
  ]);
  for (const [id, s] of Object.entries(PRESET_STYLES)) assert.deepEqual(styleProblems(s), [], id);
  assert.equal(PRESET_STYLES['preset:row'].border, 'bottom'); // Row's divider
  // every preset sets its title size, photo placement and text body: nothing beyond style
  for (const s of Object.values(PRESET_STYLES))
    assert.ok(s.titleSize && s.photoPlacement && s.textBody);
  assert.equal(PRESET_STYLES['preset:row'].photoPlacement, 'beside');
  assert.equal(PRESET_STYLES['preset:plain'].textBody, 'prose');
  const m = styleMarkup({ titleSize: 'l', photoPlacement: 'beside', textBody: 'prose' });
  assert.deepEqual(m.cls, ['li--beside', 'li--prose']);
  assert.equal(m.vars, '--li-title-size:clamp(34px, 4.4vw, 76px)');
  // the look data is gone: presets are style values only
  assert.doesNotMatch(read('src/widgets/list/presets.js'), /\blook:|shapeOf/);
  assert.equal(PRESET_STYLES['preset:panel'].textOverPhoto, 'bottom');
  const card = cloneTemplate(base, 'people', 'preset:card');
  assert.deepEqual(card.style, gridStyle(presetStyle('preset:card')));
  for (const k of GRID_STYLE_KEYS) assert.equal(card.style[k], undefined, k);
  assert.deepEqual(checkContent(T, card), []);
  const again = cloneTemplate(
    { ...base, templates: { 'tpl-ab12': tpl({ radius: 8 }) } },
    '',
    'tpl-ab12',
  );
  assert.deepEqual(again.style, { radius: 8 });
});

test('no preset-only CSS: the List stylesheet names no preset', () => {
  const scss = read('src/widgets/list/style.scss');
  assert.doesNotMatch(scss, /\.li--(card|plain|panel|row)\b/);
  assert.doesNotMatch(scss, /^\s*border:/m); // borders are inset box-shadow rings
  const css = sass.compileString(scss.replace(/@use[^;]+;/, '$bp-md: 900px; $bp-sm: 760px;')).css;
  assert.match(css, /box-shadow: var\(--item-border\), var\(--item-shadow\)/);
});

test('one fill: no item style background; the Style tab rows are retired', () => {
  // the dead editor rows (item-style-rows.js) are gone; the List's own gap label stays
  assert.equal(fs.existsSync(new URL('../src/editor/lib/item-style-rows.js', import.meta.url)), false);
  assert.equal(WIDGET_TYPES.list.config.find((c) => c.key === 'gap').label, 'Space between items');
  // no fill key, no preset fill, no --item-bg written by a style: theme.json's Background is it
  assert.equal(STYLE_KEYS.background, undefined);
  assert.equal(STYLE_KEYS.hoverBackground, undefined);
  for (const [id, st] of Object.entries(PRESET_STYLES)) {
    assert.equal(st.background, undefined, id);
    assert.equal(st.hoverBackground, undefined, id);
  }
  assert.doesNotMatch(styleMarkup({ background: 'surface', hoverBackground: 'surface-2' }).vars, /--item-bg/);
  assert.doesNotMatch(read('src/widgets/list/item-style.js'), /seeThroughTemplates|put\('--item-bg/);
});

test('ewcms check: a leftover style.background or hoverBackground warns where the fill went', () => {
  // a warning, not a problem: the template still loads (assertContent doesn't throw)
  const msg = (s) => {
    assert.deepEqual(checkContent('templates/tpl-prow.json', tpl(s)), []);
    return contentWarnings().join('\n');
  };
  const bg = msg({ border: 'bottom', background: 'transparent' });
  assert.match(bg, /"style\.background" is gone: an item's fill \(on hover too\) is its template's Background in content\/theme\.json/);
  assert.match(bg, /"roleColors\.<theme>\.templates\.tpl-prow\.background"/);
  assert.match(bg, /Remove "style\.background" \(it was "transparent"\)/);
  assert.equal(contentWarnings().length, 1);
  assert.match(msg({ hoverBackground: 'surface' }), /"style\.hoverBackground" is gone: .*\(it was "surface"\)/);
  // without it: fine, no warning
  assert.deepEqual(checkContent('templates/tpl-prow.json', tpl({ border: 'bottom' })), []);
  assert.deepEqual(contentWarnings(), []);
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
