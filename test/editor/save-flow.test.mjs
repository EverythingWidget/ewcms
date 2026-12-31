import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../../src/editor/store.js';
import { createSaveFlow } from '../../src/editor/save-flow.js';
import { createPreviewSync } from '../../src/editor/preview/preview-sync.js';
import { createTargetNav } from '../../src/editor/target-nav.js';
import { createLive } from '../../src/editor/svelte/state/live.svelte.js';
import { editComing, ui } from '../../src/editor/svelte/state/ui.svelte.js';
import { closeDialog, isOpen, argsOf } from '../../src/editor/svelte/dialogs/dialogs.svelte.js';
import { toasts } from '../../src/editor/svelte/state/toasts.svelte.js';
import { SITE } from '../../src/render/content/files.js';
import { draftKey, readDraft } from '../../src/editor/draft-copy.js';
import { paramPage } from '../helpers/test-layout.mjs';
import { routed } from '../helpers/routed.mjs';
import { commitDelay } from '../../src/editor/lib/commit-delay.js';
import {
  fakeBridge,
  fakeData,
  fakeOverlay,
  fakePointer,
  fakeReady,
  memoryStorage,
  wait,
} from '../helpers/editor-fakes.mjs';

const PAGE = 'pages/pag-home.json';
const files = () => ({
  [SITE]: { version: 1, name: 'Site', email: 'a@example.com' },
  [PAGE]: { version: 1, kind: 'page', id: 'pag-home', curtainText: 'Home', sections: [] },
});

function setup({ fail = null, storage = memoryStorage() } = {}) {
  const store = createStore();
  store.load(files());
  const bridge = fakeBridge({ path: '/' });
  const data = fakeData({ files: files(), fail });
  const flow = createSaveFlow({
    store,
    bridge,
    data,
    storage,
    win: { addEventListener() {} },
    origin: 'http://test',
    delays: { copy: 0, disk: 0 },
  });
  Object.assign(ui, { saving: false, saved: false, path: '/', status: '' });
  toasts.length = 0;
  while (isOpen('saveFailed')) closeDialog('saveFailed');
  return { store, bridge, data, storage, flow };
}

test('a save sends the unsaved files, marks them saved, and says so', async () => {
  const { store, data, flow } = setup();
  store.set(PAGE, '/curtainText', 'Welcome');
  assert.equal(await flow.save(), true);
  assert.deepEqual(Object.keys(data.saved[0]), [PAGE]);
  assert.equal(data.saved[0][PAGE].curtainText, 'Welcome');
  assert.deepEqual(store.dirtyFiles(), []);
  assert.equal(ui.saving, false);
  assert.match(ui.status, /^Saved 1 file · /);
  assert.deepEqual(
    toasts.map((t) => [t.text, t.kind]),
    [['Saved', 'ok']],
  );
});

test('nothing unsaved: a save is a no-op that succeeds; a quiet save shows no toast', async () => {
  const { store, data, flow } = setup();
  assert.equal(await flow.save(), true);
  assert.deepEqual(data.saved, []);
  store.set(PAGE, '/curtainText', 'Welcome');
  await flow.save({ quiet: true });
  assert.equal(data.saved.length, 1);
  assert.deepEqual(toasts, []);
});

test('the badge: Saved is set before the store announces the save, and follows what is left unsaved', async () => {
  const { store, flow } = setup();
  const seen = [];
  store.on(() => seen.push(ui.saved));
  store.set(PAGE, '/curtainText', 'Welcome');
  seen.length = 0;
  ui.saved = false;
  await flow.save();
  assert.deepEqual(seen, [true]);
  assert.equal(ui.saved, true);
});

test('a save waits for edits on their way to the store (Add widget is one), and sends them too', async () => {
  const { store, data, flow } = setup();
  let release;
  const slow = new Promise((r) => (release = r));
  editComing(async () => {
    await slow;
    store.set(PAGE, '/curtainText', 'Added late');
  });
  const saving = flow.save();
  await wait(10);
  assert.equal(data.saved.length, 0, 'nothing sent while the edit is on its way');
  release();
  await saving;
  assert.equal(data.saved[0][PAGE].curtainText, 'Added late');
});

test('a failed save opens the Save failed window (no toast) and keeps the edits unsaved', async () => {
  const { store, flow } = setup({ fail: 'disk full' });
  store.set(PAGE, '/curtainText', 'Welcome');
  assert.equal(await flow.save(), false);
  assert.equal(isOpen('saveFailed'), true);
  assert.deepEqual(argsOf('saveFailed'), { message: 'disk full', files: [PAGE] });
  assert.deepEqual(toasts, []);
  assert.deepEqual(store.dirtyFiles(), [PAGE]);
  assert.equal(ui.saving, false);
});

test('a save while another runs does nothing; a good save closes the failed window', async () => {
  const { store, data, flow } = setup({ fail: 'offline' });
  store.set(PAGE, '/curtainText', 'Welcome');
  await flow.save();
  assert.equal(isOpen('saveFailed'), true);
  data.fail = null;
  ui.saving = true;
  assert.equal(await flow.save(), false);
  assert.equal(data.saved.length, 0);
  ui.saving = false;
  assert.equal(await flow.save(), true);
  assert.equal(isOpen('saveFailed'), false);
});

test('only a change the preview needs reloads it: a typed site name no, the email yes', async () => {
  const { store, bridge, flow } = setup();
  store.set(SITE, '/name', 'New name');
  await flow.save();
  assert.deepEqual(bridge.called('reload'), []);
  store.set(SITE, '/email', 'b@example.com');
  await flow.save();
  assert.equal(bridge.called('reload').length, 1);
});

test("a save while the preview shows no page doesn't reload it", async () => {
  const { store, bridge, flow } = setup();
  bridge.shownPath = '';
  store.set(SITE, '/email', 'b@example.com');
  await flow.save();
  assert.deepEqual(bridge.called('reload'), []);
});

test('the copy of unsaved edits: written after an edit, gone after a save that leaves none', async () => {
  const { store, storage, flow } = setup();
  const key = draftKey('http://test', 'Site');
  flow.offerDraft([]);
  flow.keepCopy();
  store.set(PAGE, '/curtainText', 'Welcome');
  await wait(20);
  assert.deepEqual(Object.keys(readDraft(storage, key).files), [PAGE]);
  await flow.save();
  assert.equal(readDraft(storage, key), null);
});

test('a failed save keeps the copy, so a reload cannot lose the edits', async () => {
  const { store, storage, flow } = setup({ fail: 'offline' });
  const key = draftKey('http://test', 'Site');
  flow.offerDraft([]);
  store.set(PAGE, '/curtainText', 'Welcome');
  await flow.save();
  assert.deepEqual(Object.keys(readDraft(storage, key).files), [PAGE]);
});

test('a copy left by an earlier session is offered; Restore puts the edits back, Discard drops them', () => {
  const storage = memoryStorage();
  const key = draftKey('http://test', 'Site');
  const first = setup({ storage });
  first.flow.offerDraft([]);
  first.store.set(PAGE, '/curtainText', 'Unsaved title');
  first.flow.flushDraft();
  assert.ok(readDraft(storage, key));

  const restore = setup({ storage });
  let restored = 0;
  restore.flow.offerDraft([], { afterRestore: () => restored++ });
  assert.equal(isOpen('unsavedEdits'), true);
  argsOf('unsavedEdits').onrestore();
  assert.equal(restore.store.current[PAGE].curtainText, 'Unsaved title');
  assert.equal(restored, 1);
  assert.equal(toasts.at(-1).text, 'Unsaved edits restored');
  closeDialog('unsavedEdits');

  const discard = setup({ storage });
  discard.flow.offerDraft([]);
  argsOf('unsavedEdits').ondiscard();
  assert.equal(readDraft(storage, key), null);
  assert.equal(discard.store.current[PAGE].curtainText, 'Home');
  closeDialog('unsavedEdits');
});

test('edits the dev server kept across a reload: no copy is offered on top of them', () => {
  const { storage, store, flow } = setup();
  const key = draftKey('http://test', 'Site');
  storage.setItem(key, JSON.stringify({ t: 1, files: { [PAGE]: { base: 'x', ops: [] } } }));
  flow.offerDraft([PAGE]);
  assert.equal(isOpen('unsavedEdits'), false);
  assert.deepEqual(store.dirtyFiles(), []);
});

test('a change on disk made outside the editor reloads the content; unsaved edits stay on top', async () => {
  const { store, bridge, data, flow } = setup();
  store.set(PAGE, '/curtainText', 'My edit');
  data.load = async () => ({
    files: { ...files(), [PAGE]: { ...files()[PAGE], view: 'album' } },
    from: 'test',
  });
  flow.onDiskChange({ content: true, external: true });
  await wait(60);
  assert.equal(store.current[PAGE].curtainText, 'My edit');
  assert.equal(store.current[PAGE].view, 'album');
  assert.ok(toasts.some((t) => t.text === 'Changed on disk'));
  assert.deepEqual(toasts.find((t) => t.text === 'Undo was reset').files, [PAGE]);
  assert.equal(bridge.called('reload').length, 1);
});

test('a change on disk while a save is running waits for that save, then reloads once', async () => {
  const { store, data, flow } = setup();
  let finish;
  data.save = () => new Promise((r) => (finish = r));
  let loads = 0;
  const load = data.load;
  data.load = async () => (loads++, load());
  store.set(PAGE, '/curtainText', 'Saving');
  const saving = flow.save();
  await wait(0);
  flow.onDiskChange({ content: true, external: true });
  await wait(30);
  assert.equal(loads, 0);
  finish();
  await saving;
  await wait(30);
  assert.equal(loads, 1);
});

test("the editor's own writes to disk are not a change: nothing reloads", async () => {
  const { bridge, flow } = setup();
  flow.onDiskChange({ content: true, external: false });
  await wait(30);
  assert.deepEqual(bridge.called('reload'), []);
});

test('only save sends content: the other calls the editor makes read', async () => {
  const { store, data, flow } = setup();
  store.set(PAGE, '/curtainText', 'Welcome');
  await flow.loadSite();
  await flow.refreshStatus();
  assert.deepEqual(data.saved, []);
  await flow.save();
  assert.equal(data.saved.length, 1);
});

test('an item renamed while its page is shown: the preview follows it to the new address, with a redirect', async () => {
  const site = routed({
    'site.json': { name: 'Site' },
    home: { version: 1, kind: 'page', id: 'pag-home', sections: [] },
    'people/[person]': {
      version: 1,
      kind: 'page',
      id: 'pag-pslg',
      sections: [],
      ...paramPage('people/[person]', 'people'),
    },
    'sources/people.json': { version: 1, items: [{ id: 'noor', name: 'Noor' }] },
  });
  const store = createStore();
  store.load(site);
  const bridge = fakeBridge({ path: '/people/noor/' });
  const data = fakeData({ files: site });
  const flow = createSaveFlow({
    store,
    bridge,
    data,
    storage: memoryStorage(),
    win: { addEventListener() {} },
    origin: 'http://test',
  });
  Object.assign(ui, { saving: false, path: '/people/noor/' });
  toasts.length = 0;
  store.set('sources/people.json', '/items/0/id', 'noor-v');
  await flow.save();
  assert.deepEqual(bridge.called('navigate'), [['navigate', '/people/noor-v/']]);
  assert.deepEqual(bridge.called('reload'), [], 'followed, not reloaded');
  assert.deepEqual(data.saved[0]['routes.json'].redirects, [
    { from: '/people/noor/', to: '/people/noor-v/' },
  ]);
  assert.ok(toasts.some((t) => /1 redirect added/.test(t.text)));
});

test('an item renamed while its page was reached without a trailing slash: the save still follows it', async () => {
  const site = routed({
    'site.json': { name: 'Site' },
    home: { version: 1, kind: 'page', id: 'pag-home', sections: [] },
    'people/[person]': {
      version: 1,
      kind: 'page',
      id: 'pag-pslg',
      sections: [],
      ...paramPage('people/[person]', 'people'),
    },
    'sources/people.json': { version: 1, items: [{ id: 'noor', name: 'Noor' }] },
  });
  const store = createStore();
  store.load(site);
  const live = createLive(store);
  const bridge = fakeBridge({ path: '/people/noor' });
  const data = fakeData({ files: site });
  const overlay = fakeOverlay();
  const flow = createSaveFlow({
    store,
    bridge,
    data,
    storage: memoryStorage(),
    win: { addEventListener() {} },
    origin: 'http://test',
  });
  const nav = createTargetNav({
    store,
    live,
    bridge,
    overlay,
    saveFlow: flow,
    startPath: () => '/people/noor',
  });
  createPreviewSync({
    store,
    live,
    bridge,
    overlay,
    pointer: fakePointer(),
    ready: fakeReady(),
    nav,
    fonts: '',
    sendDraft: async () => {},
  });
  globalThis.location = { href: 'http://test/people/noor?edit', pathname: '/people/noor' };
  globalThis.history = { replaceState() {} };
  Object.assign(ui, { saving: false, path: '/people/noor' });
  toasts.length = 0;
  bridge.emit('navigate', '/people/noor');
  assert.equal(ui.path, '/people/noor/');
  store.set('sources/people.json', '/items/0/id', 'noor-v');
  await flow.save();
  assert.deepEqual(bridge.called('navigate'), [['navigate', '/people/noor-v/']]);
});

test('a site renamed and saved: the copy of later edits is kept under the new name, found on restart', async () => {
  const { store, storage, flow } = setup();
  flow.offerDraft([]);
  await flow.save();
  store.set(SITE, '/name', 'Renamed');
  await flow.save();
  store.set(PAGE, '/curtainText', 'After the rename');
  flow.flushDraft();
  assert.deepEqual(Object.keys(readDraft(storage, draftKey('http://test', 'Renamed')).files), [
    PAGE,
  ]);
  assert.equal(readDraft(storage, draftKey('http://test', 'Site')), null);
});

test('a save sends what a delayed field was still waiting to commit', async () => {
  const { store, data, flow } = setup();
  const typing = commitDelay(600, (v) => store.set(PAGE, '/curtainText', v));
  typing.push('Typed just now');
  assert.equal(await flow.save(), true);
  assert.equal(data.saved[0][PAGE].curtainText, 'Typed just now');
});

test('a file deleted on disk while it had unsaved edits is dropped from the editor, with a warning', async () => {
  const { store, data, flow } = setup();
  store.set(PAGE, '/curtainText', 'My edit');
  data.load = async () => ({ files: { [SITE]: files()[SITE] }, from: 'test' });
  flow.onDiskChange({ content: true, external: true });
  await wait(60);
  assert.equal(PAGE in store.current, false);
  assert.deepEqual(store.dirtyFiles(), []);
  assert.equal(toasts.at(-1).text, 'Deleted on disk');
  assert.deepEqual(toasts.at(-1).files, [PAGE]);
});

test('a list changed on both sides shows the edit-not-kept warning for its file', async () => {
  const { store, data, flow } = setup();
  await flow.loadSite();
  store.load({
    ...files(),
    [SITE]: { ...files()[SITE], menu: [{ label: 'Home' }, { label: 'About' }] },
  });
  store.set(SITE, '/menu/0/label', 'Start');
  data.load = async () => ({
    files: {
      ...files(),
      [SITE]: { ...files()[SITE], menu: [{ label: 'About' }, { label: 'Home' }] },
    },
    from: 'test',
  });
  flow.onDiskChange({ content: true, external: true });
  await wait(60);
  const warning = toasts.find((t) => t.text === 'Edit not kept: changed on disk');
  assert.deepEqual(warning.files, [SITE]);
  assert.deepEqual(store.current[SITE].menu, [{ label: 'About' }, { label: 'Home' }]);
});
