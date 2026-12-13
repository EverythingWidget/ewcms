// Unsaved edits kept over a dev-server reload (keep-unsaved.js); content writes never full-reload.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../src/editor/store.js';
import { addSection } from '../src/editor/layout-ops.js';
import { KEY, keepUnsaved, keptForReload, restoreUnsaved } from '../src/editor/keep-unsaved.js';

const F = 'pages/pag-home.json';
const fresh = () => {
  const store = createStore();
  store.load({ [F]: { version: 1, kind: 'page', id: 'pag-t145', sections: [] } });
  return store;
};
const memory = () => {
  const m = new Map();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => m.set(k, v),
    removeItem: (k) => m.delete(k),
  };
};

test('unsaved edits kept over a dev-server reload, put back as one undo step', () => {
  const store = fresh();
  addSection(store, F, 'image');
  store.markSaved([F]);
  store.set(F, '/meta', { title: 'Typed, not saved' });
  const s = memory();
  assert.equal(keptForReload(), false);
  assert.equal(keepUnsaved(store, s, 1000), true);
  assert.equal(keptForReload(), true); // no "Reload site?" prompt now
  const saved = structuredClone(store.base);
  const next = createStore();
  next.load(saved);
  assert.deepEqual(restoreUnsaved(next, s, 2000), { touched: [F], conflicts: [] });
  assert.equal(next.current[F].meta.title, 'Typed, not saved');
  assert.deepEqual(next.dirtyFiles(), [F]);
  assert.equal(s.getItem(KEY), null); // once
  next.undo();
  assert.equal(next.current[F].meta, undefined);
  // stale (another visit): dropped
  keepUnsaved(store, s, 0);
  const later = createStore();
  later.load(saved);
  assert.deepEqual(restoreUnsaved(later, s, 120_000).touched, []);
  // nothing unsaved: nothing kept
  assert.equal(keepUnsaved(later, memory()), false);
});

const sec = (id, title) => ({ id, title, widgets: [] });
const pageOf = (...sections) => ({ version: 1, kind: 'page', id: 'pag-t156', sections });
const NAV = 'site.json';
const nav = (...labels) => ({ version: 1, menu: labels.map((label) => ({ label })) });

function keptWith(files, edit) {
  const store = createStore();
  store.load(structuredClone(files));
  edit(store);
  const s = memory();
  keepUnsaved(store, s, 1000);
  return s;
}
function reloadedWith(files) {
  const next = createStore();
  next.load(structuredClone(files));
  return next;
}

test('the site changed under an editor reload: the edit lands and the agent change stays', () => {
  const saved = { [F]: pageOf(sec('sec-a', 'A'), sec('sec-b', 'B')) };
  const s = keptWith(saved, (st) => st.set(F, '/sections/0/title', 'A typed'));
  const next = reloadedWith({ [F]: pageOf(sec('sec-a', 'A'), sec('sec-b', 'B by agent')) });
  assert.deepEqual(restoreUnsaved(next, s, 2000), { touched: [F], conflicts: [] });
  assert.deepEqual(
    next.current[F].sections.map((x) => x.title),
    ['A typed', 'B by agent'],
  );
});

test("a widget the user deleted can't bring back the old text of another one", () => {
  const withText = (a, b) =>
    pageOf({
      id: 'sec-a',
      widgets: [
        { id: 'w-1', body: a },
        { id: 'w-2', body: b },
      ],
    });
  const s = keptWith({ [F]: withText('one', 'two') }, (st) =>
    st.set(F, '/sections/0/widgets', [{ id: 'w-2', body: 'two' }]),
  );
  const next = reloadedWith({ [F]: withText('one', 'two by agent') });
  restoreUnsaved(next, s, 2000);
  assert.deepEqual(next.current[F].sections[0].widgets, [{ id: 'w-2', body: 'two by agent' }]);
});

test('an edit with no clear place after the reload: the disk version stays and it is reported', () => {
  const s = keptWith({ [NAV]: nav('Home', 'About') }, (st) =>
    st.set(NAV, '/menu/0/label', 'Start'),
  );
  const next = reloadedWith({ [NAV]: nav('About', 'Home') });
  const { conflicts } = restoreUnsaved(next, s, 2000);
  assert.deepEqual(conflicts, [{ file: NAV, at: ['menu'] }]);
  assert.deepEqual(
    next.current[NAV].menu.map((x) => x.label),
    ['About', 'Home'],
  );
});
