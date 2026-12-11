// The dialogs (src/editor/svelte/dialogs/dialogs.svelte.js): every window that blocks what is behind it
// is a native <dialog> opened with showModal, mounted once in App.svelte and opened through
// state, on a stack (Media over Sources, Sources over the item dialog; at most one of each).
// Runs the real module: the test preload (test/helpers/svelte-plugin.mjs) compiles the *.svelte.js runes modules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { svelteNames, sveltePath } from './helpers/svelte-files.mjs';


const dir = new URL('../src/editor/svelte/', import.meta.url);
const read = (f) => readFileSync(new URL(f, dir), 'utf8');
const m = await import('../src/editor/svelte/dialogs/dialogs.svelte.js');
const { ui } = await import('../src/editor/svelte/state/ui.svelte.js');

// a stand-in <dialog>: open, showModal, close (its close event comes later, as in a browser)
function fakeDialog(name, log) {
  const listeners = [];
  const d = {
    open: false,
    showModal() {
      if (d.open) throw new Error(`${name} is open already`);
      d.open = true;
      log.push(`show ${name}`);
    },
    close() {
      if (!d.open) return;
      d.open = false;
      log.push(`close ${name}`);
      queueMicrotask(() => listeners.forEach((f) => f()));
    },
    addEventListener: (type, f) => type === 'close' && listeners.push(f),
    removeEventListener: () => {},
  };
  return d;
}

test('the stack: pushed puts one on top, at most one of each; popped closes it and those above', () => {
  assert.deepEqual(m.pushed([], 'sources'), ['sources']);
  assert.deepEqual(m.pushed(['sources'], 'media'), ['sources', 'media']);
  // open already: the ones above it close, no second copy
  assert.deepEqual(m.pushed(['itemDialog', 'sources', 'media'], 'sources'), [
    'itemDialog',
    'sources',
  ]);
  assert.deepEqual(m.pushed(['media'], 'media'), ['media']);
  assert.deepEqual(m.popped(['sources', 'media'], 'media'), ['sources']);
  assert.deepEqual(m.popped(['itemDialog', 'sources', 'media'], 'sources'), ['itemDialog']);
  assert.deepEqual(m.popped(['sources'], 'media'), ['sources']);
});

test('openDialog and closeDialog: the top one closes first, one of each, parameters by name', () => {
  ui.dialogs = [];
  const store = { current: {}, set() {} };
  const onpick = () => {};
  m.openItemDialog({ mode: 'item', value: null, store, onpick });
  m.openSources({ file: 'sources/people.json', index: 2 });
  assert.deepEqual(ui.dialogs, ['itemDialog', 'sources']);
  assert.equal(m.topDialog(), 'sources');
  assert.equal(m.isOpen('itemDialog'), true);
  // the item dialog's parameters are kept as given (the store is not made reactive)
  assert.equal(m.argsOf('itemDialog').store, store);
  assert.equal(m.argsOf('itemDialog').onpick, onpick);
  // Media's and Sources' are in ui (at.js puts the top one in the URL)
  assert.equal(ui.sources.file, 'sources/people.json');
  assert.equal(ui.sources.index, 2);
  m.openSources({ file: 'sources/places.json' }); // open already: stays one, on top
  assert.deepEqual(ui.dialogs, ['itemDialog', 'sources']);
  assert.equal(ui.sources.file, 'sources/places.json');
  m.closeDialog(); // the top one: back to the item dialog
  assert.deepEqual(ui.dialogs, ['itemDialog']);
  m.closeDialog('itemDialog');
  assert.deepEqual(ui.dialogs, []);
  m.closeDialog(); // nothing open: nothing happens
  assert.deepEqual(ui.dialogs, []);
  assert.throws(() => m.openDialog('publishDialog'), /Unknown dialog/);
});

test('openSources into a file reveals the item once; opening the files list does not', () => {
  ui.dialogs = [];
  m.takeSourcesReveal(); // clear a leftover
  m.openSources();
  assert.equal(m.takeSourcesReveal(), false);
  m.openSources({ file: 'sources/people.json', index: 1 });
  assert.equal(m.takeSourcesReveal(), true);
  assert.equal(m.takeSourcesReveal(), false); // one-shot
  m.closeDialog('sources');
  ui.dialogs = [];
});

test('openMedia over Sources (an image field in a source item) keeps Sources under it', async () => {
  const { openMedia } = await import('../src/editor/svelte/state/media.svelte.js');
  ui.dialogs = [];
  m.openSources({ file: 'sources/people.json', index: 0 });
  openMedia({ key: 'photos/a.webp', pick: 'sources/people.json#/0/image' });
  assert.deepEqual(ui.dialogs, ['sources', 'media']);
  assert.equal(ui.media.key, 'photos/a.webp');
  assert.equal(ui.media.pick, 'sources/people.json#/0/image');
  assert.equal('open' in ui.media, false); // the stack says what is open
  m.closeDialog('media');
  assert.deepEqual(ui.dialogs, ['sources']);
  ui.dialogs = [];
});

test('arrange: dialogs shown in stack order, the one in front shown last, the rest closed', async () => {
  const log = [];
  const opened = [];
  const all = Object.fromEntries(
    ['sources', 'media', 'publish'].map((n) => [
      n,
      { dialog: fakeDialog(n, log), onopen: () => opened.push(n) },
    ]),
  );
  m.arrange(['sources'], all);
  m.arrange(['sources', 'media'], all);
  assert.deepEqual(log, ['show sources', 'show media']);
  // Media was shown first (a refresh), Sources goes under it: Media is shown again after it
  log.length = 0;
  m.arrange(['media'], all);
  assert.deepEqual(log, ['close sources']);
  log.length = 0;
  m.arrange(['sources', 'media'], all);
  assert.deepEqual(log, ['show sources', 'close media', 'show media']);
  await Promise.resolve();
  await new Promise((r) => setTimeout(r));
  // onopen once per opening, not when only shown again for the order
  assert.deepEqual(opened, ['sources', 'media', 'sources']);
  log.length = 0;
  m.arrange([], all);
  assert.deepEqual(log.sort(), ['close media', 'close sources']);
});

test('a dialog closed by itself (Esc, its backdrop) takes its name off the stack, the one below stays', async () => {
  const log = [];
  const sources = fakeDialog('sources', log);
  const media = fakeDialog('media', log);
  const off = [m.attachDialog('sources')(sources), m.attachDialog('media')(media)];
  ui.dialogs = [];
  m.openSources();
  m.openDialog('media', { key: '', filter: 'all', pick: '', multi: null });
  m.syncDialogs();
  assert.deepEqual(log, ['show sources', 'show media']);
  media.close(); // Esc: the browser closes the dialog in front
  await new Promise((r) => setTimeout(r));
  assert.deepEqual(ui.dialogs, ['sources']);
  m.syncDialogs();
  assert.equal(sources.open, true);
  // shown again for the order: its close event doesn't take it off
  m.openDialog('media');
  ui.dialogs = ['media', 'sources'];
  m.syncDialogs();
  ui.dialogs = ['sources', 'media'];
  m.syncDialogs();
  await new Promise((r) => setTimeout(r));
  assert.deepEqual(ui.dialogs, ['sources', 'media']);
  assert.equal(sources.open && media.open, true);
  ui.dialogs = [];
  m.syncDialogs();
  off.forEach((f) => f());
});

const DIALOGS = {
  publish: 'PublishDialog',
  media: 'MediaDialog',
  sources: 'SourcesDialog',
  widgets: 'WidgetsDialog',
  addPage: 'AddPageDialog',
  makeSynced: 'MakeSyncedDialog',
  pageSettings: 'PageSettingsDialog',
  itemDialog: 'ItemDialog',
  previewDialog: 'PreviewDialog',
  saveFailed: 'SaveFailedDialog',
  unsavedEdits: 'UnsavedEditsDialog',
  firstRun: 'FirstRunDialog',
  about: 'AboutDialog',
};

test('each dialog is mounted once, in App.svelte, and is the Dialog block on the stack', () => {
  assert.deepEqual(Object.keys(DIALOGS), m.DIALOGS);
  const app = read('shell/App.svelte');
  const files = svelteNames().filter((f) => f.endsWith('.svelte'));
  for (const [name, comp] of Object.entries(DIALOGS)) {
    const mounts = files.filter((f) => new RegExp(`<${comp}[\\s/>]`).test(read(f)));
    assert.deepEqual(mounts, ['shell/App.svelte'], comp);
    assert.equal(app.match(new RegExp(`<${comp}[\\s/>]`, 'g')).length, 1, comp);
    const src = read(sveltePath(`${comp}.svelte`).slice('src/editor/svelte/'.length));
    // every window is the Dialog block (Dialog.svelte: the <dialog> on the stack), under its name
    assert.doesNotMatch(src, /^\s*<dialog\b/m, `${comp}: its own <dialog>`);
    assert.match(src, /import Dialog from '(?:\.\/|\.\.\/(?:[\w-]+\/)*)Dialog\.svelte'/, comp);
    assert.match(src, new RegExp(`<Dialog\\s+name="${name}"`), comp);
    assert.doesNotMatch(src, /export (async )?function open\b/, comp); // opened through state
  }
  // showModal only in dialogs.svelte.js (its order is the stack's)
  for (const f of files) assert.doesNotMatch(read(f), /\.showModal\(/, f);
  // the item dialog's field is its own component; Sources has no reopen workaround
  assert.doesNotMatch(read('sources/SourceField.svelte'), /<dialog/);
  assert.doesNotMatch(read('dialogs/SourcesDialog.svelte'), /let after|then\?\.\(\)/);
});

test('Esc in the editor closes the dialog in front only', () => {
  // (the editor's shortcuts: keys.js)
  const keys = readFileSync(new URL('../src/editor/keys.js', import.meta.url), 'utf8');
  assert.match(keys, /if \(topDialog\(\)\) \{\s*e\.preventDefault\(\);\s*closeDialog\(\);/);
  assert.doesNotMatch(keys, /querySelector\('dialog\[open\]'\)/);
  assert.doesNotMatch(read('shell/App.svelte'), /onkeydown=\{onKey\}/);
});

test('Add page: In the menu starts off, keeps the last pick; Add says what is missing (F37, F43, F61)', () => {
  const src = readFileSync(
    new URL('../src/editor/svelte/dialogs/AddPageDialog.svelte', import.meta.url),
    'utf8',
  );
  assert.match(src, /let linked = \$state\(false\);/);
  assert.match(src, /linked = lastLinked;/);
  assert.match(src, /lastLinked = linked;/);
  // Add needs a title and a valid slug, never In the menu
  assert.doesNotMatch(src.match(/const why = \$derived\([\s\S]*?\);/)[0], /linked/);
  assert.match(src, /title=\{why \|\| 'Add the page'\}/);
});

test('Sources waits for the content, not for a source file: a site without one still opens it and every dialog after it (G1)', () => {
  const src = read('dialogs/SourcesDialog.svelte');
  // live.loaded: any file in the store (live.svelte.js), not a source file
  assert.match(src, /const ready = \(\) => live\.loaded;/);
  assert.match(
    read('state/live.svelte.js'),
    /get loaded\(\) \{\s*version;\s*return Object\.keys\(store\.current\)\.length > 0;/,
  );
  // the empty list says so (the window is not blank)
  assert.match(src, /\{:else\}\s*<li>\s*<Hint>\s*No sources yet/);
  // Media waits for the same thing
  assert.match(read('dialogs/MediaDialog.svelte'), /const ready = \(\) => live\.loaded;/);
});

test('a dialog not ready keeps the ones above it waiting, and they all show once it is (G1)', () => {
  const log = [];
  let loaded = false;
  const sources = fakeDialog('sources', log);
  const media = fakeDialog('media', log);
  const addPage = fakeDialog('addPage', log);
  const off = [
    m.attachDialog('sources', { ready: () => loaded })(sources),
    m.attachDialog('media')(media),
    m.attachDialog('addPage')(addPage),
  ];
  ui.dialogs = [];
  m.openSources();
  m.openDialog('media', { key: '', filter: 'all', pick: '', multi: null });
  m.syncDialogs();
  assert.deepEqual(log, []); // waiting: none shown (the URL already says media=…)
  loaded = true; // the content came
  m.syncDialogs();
  assert.deepEqual(log, ['show sources', 'show media']);
  m.openAddPage();
  m.syncDialogs();
  assert.equal(addPage.open, true);
  ui.dialogs = [];
  m.syncDialogs();
  off.forEach((f) => f());
});

test('a long session: hundreds of opens and closes (buttons, Esc, backdrop, Close, stacked), the dialogs always match the stack (G1)', async () => {
  const log = [];
  const names = ['publish', 'media', 'sources', 'widgets', 'addPage', 'itemDialog'];
  const d = Object.fromEntries(names.map((n) => [n, fakeDialog(n, log)]));
  const off = names.map((n) => m.attachDialog(n)(d[n]));
  const flush = () => new Promise((r) => setTimeout(r));
  const check = (step) => {
    m.syncDialogs();
    for (const n of names) assert.equal(d[n].open, ui.dialogs.includes(n), `${step}: ${n}`);
  };
  const open = {
    publish: () => m.openPublish(),
    media: () => m.openDialog('media', { key: '', filter: 'all', pick: '', multi: null }),
    sources: () => m.openSources(),
    widgets: () => m.openWidgets({ at: 0, types: [], onpick() {} }),
    addPage: () => m.openAddPage(),
    itemDialog: () => m.openItemDialog({ mode: 'item', value: null }),
  };
  ui.dialogs = [];
  let seed = 7;
  const rnd = (n) => (seed = (seed * 1103515245 + 12345) % 2 ** 31) % n;
  for (let step = 0; step < 600; step++) {
    const what = rnd(6);
    const top = m.topDialog();
    if (what < 3) open[names[rnd(names.length)]]();
    else if (what === 3 && top)
      d[top].close(); // Esc or the backdrop: the browser closes the one in front
    else if (what === 4 && top)
      m.closeDialog(); // its Close button, or the editor's Esc
    else if (what === 5) m.closeDialog(ui.dialogs[0]); // a pick that closes them all (Media's use)
    await flush(); // the close events come later
    check(step);
  }
  // after all that, each one still opens on its own and closes again
  for (const n of names) {
    ui.dialogs = [];
    check(`${n} closed`);
    open[n]();
    check(`${n} open`);
    assert.deepEqual(ui.dialogs, [n]);
    d[n].close();
    await flush();
    check(`${n} closed again`);
    assert.deepEqual(ui.dialogs, []);
  }
  off.forEach((f) => f());
});

test('Add page: what was typed as it opened stays; the URL name is a value that follows the title (F101)', () => {
  const src = readFileSync(
    new URL('../src/editor/svelte/dialogs/AddPageDialog.svelte', import.meta.url),
    'utf8',
  );
  // emptied when it closes, not as it opens
  assert.doesNotMatch(src, /async function onopen\(\) \{[^}]*title = typed/);
  assert.match(src, /onclose=\{reset\}/);
  // the slug: the field's value (not a placeholder) until typed in itself
  assert.match(src, /if \(!untrack\(\(\) => slugTyped\)\) typed = auto;/);
  assert.doesNotMatch(src, /placeholder=\{slugify\(title\)/);
});
