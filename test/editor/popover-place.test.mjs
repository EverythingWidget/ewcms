import test from 'node:test';
import assert from 'node:assert/strict';
import {
  popoverWidth,
  popoverMaxWidth,
  popoverLeft,
} from '../../src/editor/svelte/controls/popover-side.js';

const EDGE = 8;
const box = { left: 0, right: 400, width: 400 };

test('popoverWidth: px, anchor (at least the trigger / min), fit (trigger, content, pane − 16)', () => {
  assert.equal(popoverWidth({ width: 190, triggerW: 80, contentW: 200, maxW: 384 }), 190);
  assert.equal(popoverWidth({ width: 'anchor', min: 190, triggerW: 80, contentW: 40, maxW: 384 }), 190);
  assert.equal(popoverWidth({ width: 'anchor', min: 190, triggerW: 240, contentW: 40, maxW: 384 }), 240);
  assert.equal(popoverWidth({ width: 'fit', triggerW: 152, contentW: 100, maxW: 384 }), 152);
  assert.equal(popoverWidth({ width: 'fit', triggerW: 152, contentW: 326, maxW: 384 }), 326);
  assert.equal(popoverWidth({ width: 'fit', triggerW: 152, contentW: 500, maxW: 384 }), 384);
  assert.equal(popoverMaxWidth({ width: 400 }), 384);
  assert.equal(popoverMaxWidth({ left: 0, right: 400 }), 384);
});

test('popoverLeft: start, center, end, then 8px inside the pane', () => {
  assert.equal(
    popoverLeft({ align: 'start', triggerLeft: 12, triggerW: 152, w: 200, box, edge: EDGE }),
    12,
  );
  assert.equal(
    popoverLeft({ align: 'end', triggerLeft: 200, triggerW: 152, w: 200, box, edge: EDGE }),
    152,
  );
  assert.equal(
    popoverLeft({ align: 'center', triggerLeft: 300, triggerW: 80, w: 384, box, edge: EDGE }),
    8,
  );
  assert.equal(
    popoverLeft({ align: 'start', triggerLeft: 12, triggerW: 152, w: 384, box, edge: EDGE }),
    8,
  );
});

