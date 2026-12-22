import { test } from 'node:test';
import assert from 'node:assert/strict';

const { widgetType } = await import('../../src/widgets/index.js');

test("the built-ins declare what was the editor's list: kept blanks, a CSS variable, a class", () => {
  const setting = (type, key) => widgetType(type).settings.find((f) => f.key === key);
  const config = (type, key) => widgetType(type).config.find((c) => c.key === key);
  assert.equal(setting('button', 'label').blank, 'keep');
  for (const f of widgetType('form').settings) assert.equal(f.blank, undefined, f.key);
  const gap = config('list', 'gap').inPlace;
  assert.deepEqual([gap.on, gap.var], ['.list__items--grid', '--list-gap']);
  assert.equal(gap.value({ gap: 0 }), null);
  assert.equal(gap.value({ gap: 3 }), 3);
  assert.deepEqual(
    { ...config('button', 'textOverflow').inPlace },
    { on: '.btn', class: 'buttonwidget--wrap', when: 'wrap' },
  );
});
