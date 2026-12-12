import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  WIDGET_TABS,
  WIDGET_TAB_KEY,
  autoPatch,
  boxLabels,
  layoutParts,
  scaleHint,
  scalePatch,
  sizePatch,
  widgetTabOf,
} from '../src/editor/widget-layout.js';
import { WIDGET_TYPES } from '../src/widgets/index.js';
import { placementOf } from '../src/render/layout/place.js';
import { hasFitWidth, hasScaleToFit } from '../src/render/layout/type.js';

test('the widget pop-up: Content | Layout, the last tab kept once for every widget', () => {
  assert.deepEqual(
    WIDGET_TABS.map(([t]) => t),
    ['content', 'layout'],
  );
  assert.equal(widgetTabOf({}), 'content');
  assert.equal(widgetTabOf(undefined), 'content');
  assert.equal(widgetTabOf({ [WIDGET_TAB_KEY]: 'layout' }), 'layout');
  assert.equal(widgetTabOf({ [WIDGET_TAB_KEY]: 'motion' }), 'content'); // unknown
  // kept in ui.sections (editor:ui, as the page tabs), not per widget
  // both tabs in one cell: the taller one's height
});

test('each type: what its Layout tab shows (its definition)', () => {
  const want = {
    text: ['size', 'layer', 'position', 'link', 'placement', 'scale'],
    button: ['size', 'layer', 'position', 'link', 'options', 'box', 'placement'],
    image: ['size', 'layer', 'position', 'link', 'box', 'placement'],
    hero: ['size', 'layer', 'position', 'link'],
    form: ['size', 'layer', 'position', 'link'],
    map: ['size', 'layer', 'position', 'link'],
    video: ['size', 'layer', 'position', 'link'],
    embed: ['size', 'layer', 'position', 'link'],
    list: ['size', 'layer', 'position', 'link', 'options'],
  };
  assert.deepEqual(Object.keys(WIDGET_TYPES).sort(), Object.keys(want).sort());
  for (const [type, parts] of Object.entries(want))
    assert.deepEqual(layoutParts(type), parts, type);
  // read from the definition, not the type's name
  assert.deepEqual(layoutParts({ type: 'mine', scaleToFit: true, size: false }), [
    'layer',
    'position',
    'link',
    'scale',
  ]);
  assert.equal(hasFitWidth({ fitWidth: true }), true);
  assert.equal(hasFitWidth('text'), true);
  assert.equal(hasFitWidth('button'), false);
  assert.equal(hasScaleToFit('image'), false);
});

test('Content box labels; one patch for each home of a setting', () => {
  assert.deepEqual(
    boxLabels(placementOf('image')).map(([v, l]) => [v, l]),
    [
      ['fit', 'Contain'],
      ['fill', 'Cover'],
    ],
  );
  assert.deepEqual(
    boxLabels(placementOf('button')).map(([v, l]) => [v, l]),
    [
      ['fit', 'Fit'],
      ['fill', 'Fill'],
    ],
  );
  assert.deepEqual(autoPatch(true, 9), sizePatch('auto', { rows: 9 }));
  assert.deepEqual(autoPatch(false, 9), { size: 'rows', aspect: undefined, rows: 9 });
  assert.deepEqual(scalePatch(true), { scale: true });
  assert.deepEqual(scalePatch(false), { scale: undefined });
  assert.doesNotMatch(scaleHint(true) + scaleHint(false), /image/);
  // the toolbar's shortcuts write through the same functions
});
