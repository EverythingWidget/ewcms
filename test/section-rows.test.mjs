// A section's height: Custom rows, and a fixed-rows widget's spilt text growing its section.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../src/editor/store.js';
import { setSectionRows } from '../src/editor/layout-ops.js';

const P = 'pages/pag-home.json';
const page = () => ({
  version: 1,
  kind: 'page',
  id: 'pag-home',
  meta: { title: 'H', description: 'x' },
  sections: [
    {
      id: 'sec-a',
      height: 'custom',
      rows: { min: 57 },
      widgets: [{ id: 'wdg-a', type: 'text', layout: { base: { col: 1, span: 60 } } }],
    },
  ],
});

test('a typed Custom row count applies (no clamp to the old value)', () => {
  const store = createStore();
  store.load({ [P]: page() });
  assert.ok(setSectionRows(store, P, 0, 64));
  assert.equal(store.current[P].sections[0].rows.min, 64);
});

