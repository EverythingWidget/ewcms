// The editor updates a widget in the preview in place only as its fields declare (the widget
// format, src/widgets/index.js: a setting's blank / inPlace.after, a config entry's inPlace); the
// patch code itself names no widget (src/editor/widget-fields.js, layout-sync.js patchTexts,
// preview-runtime.js writeText).
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { BUILTIN_WIDGETS, widgetType } = await import('../src/widgets/index.js');

// code without its comments
/** The source from `start` to the end of the body it opens (after its parameters; braces balanced). */

// the built-ins whose names aren't also a field's or [data-edit]'s type ('text', 'image')
const NAMES = BUILTIN_WIDGETS.map((w) => w.type).filter((t) => t !== 'text' && t !== 'image');

test('the patch code names no widget type (nor its classes or modules)', () => {
  assert.deepEqual(NAMES.sort(), ['button', 'embed', 'form', 'hero', 'list', 'map', 'video']);
  // nor imports a widget's module
});

test("the built-ins declare what was the editor's list: kept blanks, a CSS variable, a class", () => {
  const setting = (type, key) => widgetType(type).settings.find((f) => f.key === key);
  const config = (type, key) => widgetType(type).config.find((c) => c.key === key);
  for (const key of ['title', 'eyebrow', 'body']) assert.equal(setting('hero', key).blank, 'keep');
  assert.equal(setting('button', 'label').blank, 'keep');
  assert.equal(typeof setting('hero', 'title').inPlace.after, 'function');
  // a Form shows defaults or leaves its texts out when emptied: rendered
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
