// #124: typing in a Text doesn't format the saved copy again on every keystroke. The saved
// copy's comparable form is worked out once (at load or save), so 20 keystrokes format no more
// than the current copy needs.
import { test, mock } from 'bun:test';
import assert from 'node:assert/strict';

let formatted = [];
const real = { ...(await import('../src/editor/lib/json-format.js')) };
mock.module('../src/editor/lib/json-format.js', () => ({
  ...real,
  formatJSON: (v, o) => (formatted.push(v), real.formatJSON(v, o)),
}));
const { createStore } = await import('../src/editor/store.js');

const F = 'pages/pag-t124.json';
const page = () => ({
  version: 1,
  kind: 'page',
  id: 'pag-t124',
  title: 'T',
  sections: [{ id: 'sec-t124', widgets: [{ id: 'wdg-t124', type: 'text', body: 'Hello' }] }],
});

test('20 keystrokes in a Text: the saved copy is formatted at most once, at load or save', () => {
  const store = createStore();
  store.load({ [F]: page() });
  const saved = store.base[F];
  formatted = [];
  for (let i = 0; i < 20; i++) {
    store.set(F, '/sections/0/widgets/0/body', `Hello${'!'.repeat(i + 1)}`, { key: 'text:b' });
    store.dirtyFiles();
    store.changeCount();
  }
  assert.deepEqual(store.dirtyFiles(), [F]);
  const ofSaved = formatted.filter((v) => v === saved).length;
  assert.ok(ofSaved <= 1, `the saved copy formatted ${ofSaved} times`);
  assert.equal(formatted.length, ofSaved, 'the unsaved check formats nothing to text');
  store.markSaved([F]);
  formatted = [];
  store.set(F, '/sections/0/widgets/0/body', 'Hello again', { key: 'text:c' });
  assert.deepEqual(store.dirtyFiles(), [F]);
});
