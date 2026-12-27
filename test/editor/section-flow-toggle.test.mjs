import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../../src/editor/store.js';
import { addWidget, setSection } from '../../src/editor/overlay/layout-ops.js';
import { baseOf } from '../../src/render/layout/index.js';

const F = 'pages/pag-home.json';

const page = () => ({
  version: 1,
  kind: 'page',
  id: 'pag-home',
  sections: [
    {
      id: 'sec-flow',
      widgets: [
        {
          id: 'wdg-one1',
          type: 'text',
          size: 'rows',
          body: [{ style: 'paragraph', text: [{ t: 'One' }] }],
          layout: { base: { col: 8, span: 40, row: 3, rows: 6 } },
        },
        {
          id: 'wdg-two2',
          type: 'image',
          size: 'rows',
          src: 'cover',
          layout: { base: { col: 56, span: 40, row: 11, rows: 10 } },
        },
      ],
    },
  ],
});

test('toggling Free to Stacked to Free preserves every stored row and rows', () => {
  const store = createStore();
  store.load({ [F]: page() });
  const before = store.current[F].sections[0].widgets.map((widget) => ({
    id: widget.id,
    row: baseOf(widget).row,
    rows: baseOf(widget).rows,
  }));
  setSection(store, F, 0, { flow: 'stacked' });
  assert.equal(store.current[F].sections[0].flow, 'stacked');
  for (const widget of store.current[F].sections[0].widgets) {
    const was = before.find((item) => item.id === widget.id);
    assert.equal(baseOf(widget).row, was.row);
    assert.equal(baseOf(widget).rows, was.rows);
  }
  setSection(store, F, 0, { flow: undefined });
  assert.equal(store.current[F].sections[0].flow, undefined);
  for (const widget of store.current[F].sections[0].widgets) {
    const was = before.find((item) => item.id === widget.id);
    assert.equal(baseOf(widget).row, was.row);
    assert.equal(baseOf(widget).rows, was.rows);
  }
});

test('switching back to Free gives a stacked widget with no stored row a free row', () => {
  const store = createStore();
  store.load({
    [F]: {
      version: 1,
      kind: 'page',
      id: 'pag-home',
      sections: [{ id: 'sec-flow', flow: 'stacked', widgets: [] }],
    },
  });
  const added = addWidget(store, F, 0, 'text');
  assert.equal(baseOf(added).row, undefined);
  setSection(store, F, 0, { flow: undefined });
  const widget = store.current[F].sections[0].widgets[0];
  assert.equal(store.current[F].sections[0].flow, undefined);
  assert.equal(Number.isInteger(baseOf(widget).row) && baseOf(widget).row >= 1, true);
});
