// Unsaved edits meeting a change on disk (store.rebase) and a file the server rewrote (store.files):
// where each edit lands, what undo can still do, and what is unsaved. Items are matched by
// identity (id, from), not by position.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../src/editor/store.js';
import { commitDelay } from '../src/editor/lib/commit-delay.js';
import { editsLanded } from '../src/editor/svelte/state/ui.svelte.js';

const P = 'pages/pag-home.json';
const ROUTES = 'routes.json';
const section = (id, title) => ({ id, title, widgets: [] });
const page = (...sections) => ({ version: 1, kind: 'page', id: 'pag-home', sections });
const routes = (...from) => ({ version: 1, redirects: from.map((f) => ({ from: f, to: '/x/' })) });
const titles = (data) => data.sections.map((s) => s.title);

function loaded(files) {
  const store = createStore();
  store.load(structuredClone(files));
  return store;
}

test('a section inserted on disk: the rename stays on its own section', () => {
  const disk = page(section('sec-a', 'A'), section('sec-b', 'B'), section('sec-c', 'C'));
  const store = loaded({ [P]: disk });
  store.set(P, '/sections/1/title', 'B renamed');
  const remote = page(
    section('sec-a', 'A'),
    section('sec-new', 'New'),
    section('sec-b', 'B'),
    section('sec-c', 'C'),
  );
  const { moved, conflicts } = store.rebase({ [P]: remote });
  assert.deepEqual(moved, [P]);
  assert.deepEqual(conflicts, []);
  assert.deepEqual(titles(store.current[P]), ['A', 'New', 'B renamed', 'C']);
  assert.deepEqual(titles(store.base[P]), ['A', 'New', 'B', 'C']);
  assert.deepEqual(store.dirtyFiles(), [P]);
});

test('a redirect removed on disk: the edit stays on its own redirect and every redirect has a from', () => {
  const store = loaded({ [ROUTES]: routes('/a/', '/b/', '/c/') });
  store.set(ROUTES, '/redirects/1/to', '/edited/');
  store.rebase({ [ROUTES]: routes('/b/', '/c/') });
  assert.deepEqual(store.current[ROUTES].redirects, [
    { from: '/b/', to: '/edited/' },
    { from: '/c/', to: '/x/' },
  ]);
});

test('a section the user added stays, after the section it followed, when disk inserted another', () => {
  const store = loaded({ [P]: page(section('sec-a', 'A'), section('sec-b', 'B')) });
  store.set(P, '/sections', [
    section('sec-a', 'A'),
    section('sec-mine', 'Mine'),
    section('sec-b', 'B'),
  ]);
  store.rebase({
    [P]: page(section('sec-a', 'A'), section('sec-b', 'B'), section('sec-disk', 'Disk')),
  });
  assert.deepEqual(titles(store.current[P]), ['A', 'Mine', 'B', 'Disk']);
});

test('a section the user moved keeps its place; a section from disk joins after the one it followed there', () => {
  const store = loaded({
    [P]: page(section('sec-a', 'A'), section('sec-b', 'B'), section('sec-c', 'C')),
  });
  store.set(P, '/sections', [section('sec-c', 'C'), section('sec-a', 'A'), section('sec-b', 'B')]);
  store.rebase({
    [P]: page(
      section('sec-a', 'A'),
      section('sec-b', 'B'),
      section('sec-c', 'C'),
      section('sec-d', 'D'),
    ),
  });
  assert.deepEqual(titles(store.current[P]), ['C', 'D', 'A', 'B']);
});

test('an item the user edited was removed on disk: the disk version stays and the place is reported', () => {
  const store = loaded({ [ROUTES]: routes('/a/', '/b/') });
  store.set(ROUTES, '/redirects/0/to', '/edited/');
  const { conflicts } = store.rebase({ [ROUTES]: routes('/b/') });
  assert.deepEqual(store.current[ROUTES].redirects, [{ from: '/b/', to: '/x/' }]);
  assert.deepEqual(conflicts, [{ file: ROUTES, at: ['redirects', '/a/'] }]);
});

test('an item the user removed that disk changed: it stays as on disk and is reported', () => {
  const store = loaded({ [P]: page(section('sec-a', 'A'), section('sec-b', 'B')) });
  store.set(P, '/sections', [section('sec-a', 'A')]);
  const { conflicts } = store.rebase({
    [P]: page(section('sec-a', 'A'), section('sec-b', 'B on disk')),
  });
  assert.deepEqual(titles(store.current[P]), ['A', 'B on disk']);
  assert.equal(conflicts.length, 1);
});

test('an item the user removed that disk left alone: it stays removed, no conflict', () => {
  const store = loaded({ [P]: page(section('sec-a', 'A'), section('sec-b', 'B')) });
  store.set(P, '/sections', [section('sec-b', 'B')]);
  const { conflicts } = store.rebase({
    [P]: page(section('sec-a', 'A'), section('sec-b', 'B'), section('sec-c', 'C')),
  });
  assert.deepEqual(titles(store.current[P]), ['B', 'C']);
  assert.deepEqual(conflicts, []);
});

test('an edit and a disk change on different fields of one item both land', () => {
  const store = loaded({ [P]: page(section('sec-a', 'A')) });
  store.set(P, '/sections/0/title', 'Mine');
  const remote = page({ ...section('sec-a', 'A'), note: 'disk' });
  store.rebase({ [P]: remote });
  assert.deepEqual(store.current[P].sections[0], {
    id: 'sec-a',
    title: 'Mine',
    widgets: [],
    note: 'disk',
  });
});

test('undo: kept for files disk did not change, dropped for the ones it did; a rebase clears those steps', () => {
  const store = loaded({ [P]: page(section('sec-a', 'A')), [ROUTES]: routes('/a/') });
  store.set(P, '/sections/0/title', 'Mine');
  store.set(ROUTES, '/redirects/0/to', '/e/');
  store.rebase({ [P]: page(section('sec-a', 'A'), section('sec-b', 'B')) });
  assert.equal(store.canUndo(), true, 'the routes step is kept');
  assert.equal(store.undo(), true);
  assert.equal(store.current[ROUTES].redirects[0].to, '/x/');
  assert.equal(store.canUndo(), false, 'the page step is gone');
  assert.equal(store.current[P].sections[0].title, 'Mine');
});

test('redo of a file that disk changed is dropped too', () => {
  const store = loaded({ [P]: page(section('sec-a', 'A')) });
  store.set(P, '/sections/0/title', 'Mine');
  store.undo();
  assert.equal(store.canRedo(), true);
  store.rebase({ [P]: page(section('sec-z', 'Z'), section('sec-a', 'A')) });
  assert.equal(store.canRedo(), false);
});

test('a new edit clears redo; a batch undoes in reverse order', () => {
  const store = loaded({ [P]: page(section('sec-a', 'A')) });
  store.set(P, '/sections/0/title', 'one');
  store.undo();
  assert.equal(store.canRedo(), true);
  store.set(P, '/sections/0/title', 'two');
  assert.equal(store.canRedo(), false);
  store.batch(() => {
    store.set(P, '/sections/0/title', 'x');
    store.set(P, '/sections/0/title', 'y');
  });
  store.undo();
  assert.equal(store.current[P].sections[0].title, 'two');
});

test('files the server replaced lose their undo steps: a page operation rewrote routes.json', () => {
  const store = loaded({ [P]: page(section('sec-a', 'A')), [ROUTES]: routes('/a/', '/b/', '/c/') });
  store.set(ROUTES, '/redirects/2/to', '/e/');
  store.markSaved([ROUTES]);
  // the server drops the first redirect; an ordinary undo must not write old positions into it
  store.files({ [ROUTES]: routes('/b/', '/c/') });
  assert.equal(store.canUndo(), false);
  assert.equal(store.undo(), false);
  assert.deepEqual(
    store.current[ROUTES].redirects.map((r) => r.from),
    ['/b/', '/c/'],
  );
});

test('a file removed on disk is gone from the editor; the others can still be saved', () => {
  const store = loaded({ [P]: page(section('sec-a', 'A')), [ROUTES]: routes('/a/') });
  store.set(P, '/sections/0/title', 'Mine');
  store.set(ROUTES, '/redirects/0/to', '/e/');
  const { gone } = store.rebase(
    { [ROUTES]: structuredClone(store.base[ROUTES]) },
    { complete: true },
  );
  assert.deepEqual(gone, [{ file: P, unsaved: true }]);
  assert.equal(P in store.current, false);
  assert.deepEqual(store.dirtyFiles(), [ROUTES]);
  assert.equal(store.canRedo(), false);
  store.undo();
  assert.equal(store.current[ROUTES].redirects[0].to, '/x/');
});

test('a partial list of files never deletes the ones it leaves out', () => {
  const store = loaded({ [P]: page(section('sec-a', 'A')), [ROUTES]: routes('/a/') });
  const { gone } = store.rebase({ [ROUTES]: routes('/a/', '/b/') });
  assert.deepEqual(gone, []);
  assert.ok(P in store.current);
});

test('a value cleared and typed back is not unsaved, whatever the key order', () => {
  const store = loaded({
    [P]: { version: 1, kind: 'page', id: 'pag-home', curtainText: 'Home', sections: [] },
  });
  store.remove(P, '/curtainText');
  store.set(P, '/curtainText', 'Home');
  assert.deepEqual(store.dirtyFiles(), []);
  assert.equal(store.changeCount(), 0);
  assert.deepEqual(store.changes(P), []);
});

test('typing in a delayed field and saving at once: the value is committed first', async () => {
  const seen = [];
  const typing = commitDelay(600, (v) => seen.push(v));
  typing.push('https://youtu.be/abc');
  assert.deepEqual(seen, []);
  await editsLanded();
  assert.deepEqual(seen, ['https://youtu.be/abc']);
  typing.push('later');
  typing.cancel();
  await editsLanded();
  assert.deepEqual(seen, ['https://youtu.be/abc'], 'a cancelled value is not committed');
});

// Lists with no ids (menus, paragraphs, the palette): when both sides changed one, edits can't be
// matched to items, so the disk list stays and the list is reported.
const SITE_FILE = 'site.json';
const nav = (...labels) => ({
  version: 1,
  menu: labels.map((label) => ({ label, href: '/' + label })),
});
const labels = (data) => data.menu.map((x) => x.label);

test('a menu relabelled while disk swapped its first two links: the disk list stays, reported', () => {
  const store = loaded({ [SITE_FILE]: nav('Home', 'About', 'Work') });
  store.set(SITE_FILE, '/menu/0/label', 'Start');
  const { conflicts } = store.rebase({ [SITE_FILE]: nav('About', 'Home', 'Work') });
  assert.deepEqual(labels(store.current[SITE_FILE]), ['About', 'Home', 'Work']);
  assert.deepEqual(conflicts, [{ file: SITE_FILE, at: ['menu'] }]);
});

test('a menu relabelled while disk appended a link: the disk list stays, reported', () => {
  const store = loaded({ [SITE_FILE]: nav('Home', 'About') });
  store.set(SITE_FILE, '/menu/1/label', 'Us');
  const { conflicts } = store.rebase({ [SITE_FILE]: nav('Home', 'About', 'Contact') });
  assert.deepEqual(labels(store.current[SITE_FILE]), ['Home', 'About', 'Contact']);
  assert.equal(conflicts.length, 1);
});

test('a link appended in the editor while disk edited another link: the disk list stays, reported', () => {
  const store = loaded({ [SITE_FILE]: nav('Home', 'About') });
  store.set(SITE_FILE, '/menu', [...store.current[SITE_FILE].menu, { label: 'Mine', href: '/m' }]);
  const { conflicts } = store.rebase({ [SITE_FILE]: nav('Home', 'About us') });
  assert.deepEqual(labels(store.current[SITE_FILE]), ['Home', 'About us']);
  assert.equal(conflicts.length, 1);
});

test('paragraphs reversed on disk while one is edited here: the disk order stays, reported', () => {
  const para = (text) => ({ style: 'body', text: [{ t: text }] });
  const text = (...t) => ({ version: 1, body: t.map(para) });
  const store = loaded({ [SITE_FILE]: text('one', 'two', 'three') });
  store.set(SITE_FILE, '/body/1/text/0/t', 'two typed');
  const { conflicts } = store.rebase({ [SITE_FILE]: text('three', 'two', 'one') });
  assert.deepEqual(
    store.current[SITE_FILE].body.map((p) => p.text[0].t),
    ['three', 'two', 'one'],
  );
  assert.equal(conflicts.length, 1);
});

test('an unnumbered list both sides changed only inside items, same order: both edits land', () => {
  const store = loaded({ [SITE_FILE]: nav('Home', 'About', 'Work') });
  store.set(SITE_FILE, '/menu/0/label', 'Start');
  const { conflicts } = store.rebase({ [SITE_FILE]: nav('Home', 'About', 'Projects') });
  assert.deepEqual(labels(store.current[SITE_FILE]), ['Start', 'About', 'Projects']);
  assert.deepEqual(conflicts, []);
});

test('a list only disk changed, or only the user changed, is no conflict', () => {
  const store = loaded({ [SITE_FILE]: nav('Home', 'About'), [P]: page(section('sec-a', 'A')) });
  store.set(P, '/sections/0/title', 'Mine');
  const { conflicts } = store.rebase({
    [SITE_FILE]: nav('About', 'Home'),
    [P]: page(section('sec-a', 'A')),
  });
  assert.deepEqual(labels(store.current[SITE_FILE]), ['About', 'Home']);
  assert.equal(store.current[P].sections[0].title, 'Mine');
  assert.deepEqual(conflicts, []);
});

test('a rebase reports the files whose undo it dropped, and leaves the undo of unchanged files', () => {
  const store = loaded({ [P]: page(section('sec-a', 'A')), [SITE_FILE]: nav('Home') });
  store.set(P, '/sections/0/title', 'Mine');
  const first = store.rebase({ [P]: page(section('sec-a', 'A'), section('sec-b', 'B')) });
  assert.deepEqual(first.undoReset, [P]);
  assert.equal(store.canUndo(), false);
  store.set(SITE_FILE, '/menu/0/label', 'Start');
  const second = store.rebase({ [P]: page(section('sec-a', 'A'), section('sec-c', 'C')) });
  assert.deepEqual(second.undoReset, []); // the page has no undo steps left
  assert.equal(store.canUndo(), true); // the menu edit can still be undone
});
