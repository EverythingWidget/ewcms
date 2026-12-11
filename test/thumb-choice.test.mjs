// ThumbChoice (docs/building-blocks.md): a choice of options, each a thumbnail with its label
// under it, built on SegmentedControl (variant "thumbs"), the caller drawing each thumbnail.
// The cookie banner's Style uses it, and its thumbnails follow Place and Side.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sveltePath } from './helpers/svelte-files.mjs';

const read = (f) => readFileSync(sveltePath(f), 'utf8');

test('ThumbChoice is a SegmentedControl of variant thumbs; each tile is the thumb snippet and the label', () => {
  const t = read('controls/ThumbChoice.svelte');
  assert.match(t, /import SegmentedControl from '(?:\.\/|\.\.\/(?:[\w-]+\/)*)SegmentedControl\.svelte'/);
  assert.match(t, /<SegmentedControl\s+variant="thumbs"/);
  assert.match(t, /\{@render thumb\?\.\(o\)\}/);
  assert.match(t, /<span class="thumb-choice__label">\{o\.text\}<\/span>/);
});

test('ThumbChoice disabled: inert and in quiet colours', () => {
  const t = read('controls/ThumbChoice.svelte');
  // the disabled look and behaviour are SegmentedControl's
  assert.match(t, /<SegmentedControl[\s\S]*?\{disabled\}/);
  const seg = read('controls/SegmentedControl.svelte');
  assert.match(seg, /inert=\{disabled\}/);
  assert.match(seg, /disabled=\{o\.disabled \|\| disabled\}/);
  const styles = t.slice(t.indexOf('<style'));
  assert.doesNotMatch(styles, /opacity/);
});

test("the cookie banner's Style is a ThumbChoice in a Field; the on/off switch is in the card's bar", () => {
  const p = read('site-settings/SiteSettingsPanel.svelte');
  assert.match(p, /import ThumbChoice from '(?:\.\/|\.\.\/(?:[\w-]+\/)*)ThumbChoice\.svelte'/);
  assert.match(p, /<Field label="Style"[^>]*>\s*<ThumbChoice/);
  const card = p.slice(p.indexOf('key="site-settings:cookies"'));
  assert.match(card, /^[\s\S]*?\{#snippet bar\(\)\}\s*<Switch\s+label="Cookie banner"/);
});

test('the Style thumbnails follow Place (top or bottom) and, for the pill, Side (left or right)', () => {
  const p = read('site-settings/SiteSettingsPanel.svelte');
  assert.match(p, /const BAR_Y = \$derived\(atTop \? 1 : 58\);/);
  assert.match(
    p,
    /const PILL = \$derived\(\{ x: bannerSide === 'left' \? 8 : 58, y: atTop \? 8 : 48 \}\);/,
  );
  assert.match(p, /<rect class="site-settings-panel__mini-banner" x="1" y=\{BAR_Y\} width="94" height="13" \/>/);
  assert.match(
    p,
    /<rect class="site-settings-panel__mini-banner" x=\{PILL\.x\} y=\{PILL\.y\} width="30" height="16" rx="8" \/>/,
  );
});
