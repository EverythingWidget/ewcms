// The image widget's content box and place (--fit / --pos).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { image } from '../src/widgets/image/index.js';
import { widgetVars } from '../src/render/layout/index.js';
import { PLACES } from '../src/render/layout/place.js';

const vars = (w) =>
  widgetVars({ id: 'wdg-1', type: 'image', layout: { base: { col: 1, span: 10, row: 1 } }, ...w });

test('image: no Fit / Position fields of its own; nine places row by row', () => {
  assert.ok(!image.settings.some((f) => ['imageFit', 'imagePos'].includes(f.key)));
  assert.deepEqual(image.placement, { media: true, fill: true, place: 'center' });
  assert.equal(PLACES.length, 9);
  assert.equal(PLACES[2][0], 'right top');
  assert.equal(PLACES[4][0], 'center');
});

test('image: --fit / --pos from box / place, else the stylesheet (cover, centred)', () => {
  assert.doesNotMatch(vars({}), /--fit|--pos/);
  assert.match(vars({ box: 'fit', place: 'right top' }), /;--fit:contain;--pos:right top/);
  assert.match(vars({ box: 'nope', place: 'x;color:red' }), /;--fit:cover;--pos:center/);
});

