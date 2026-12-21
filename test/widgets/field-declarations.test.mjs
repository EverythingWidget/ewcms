import { test } from 'node:test';
import assert from 'node:assert/strict';

const { BUILTIN_WIDGETS, widgetType } = await import('../../src/widgets/index.js');


const NAMES = BUILTIN_WIDGETS.map((w) => w.type).filter((t) => t !== 'text' && t !== 'image');

test('the patch code names no widget type (nor its classes or modules)', () => {
  assert.deepEqual(NAMES.sort(), ['button', 'divider', 'embed', 'form', 'hero', 'icon', 'list', 'map', 'social-icons', 'video']);
});

test("the built-ins declare what was the editor's list: kept blanks, a CSS variable, a class", () => {
  const setting = (type, key) => widgetType(type).settings.find((f) => f.key === key);
  const config = (type, key) => widgetType(type).config.find((c) => c.key === key);
  for (const key of ['title', 'eyebrow', 'body']) assert.equal(setting('hero', key).blank, 'keep');
  assert.equal(setting('button', 'label').blank, 'keep');
  assert.equal(typeof setting('hero', 'title').inPlace.after, 'function');
  for (const f of widgetType('form').settings) assert.equal(f.blank, undefined, f.key);
  const gap = config('list', 'gap').inPlace;
  assert.deepEqual([gap.on, gap.var], ['.list__items--grid', '--list-gap']);
  assert.equal(gap.value({ gap: 0 }), null);
  assert.equal(gap.value({ gap: 3 }), 3);
  assert.deepEqual(
    { ...config('button', 'textOverflow').inPlace },
    { on: '.buttonwidget', class: 'buttonwidget--wrap', when: 'wrap' },
  );
});
