// Synced sections (issue #2): one section in content/en/synced/sy-….json, shown on pages by a
// reference { id, synced, enabled? }; files.js resolveSynced expands the references.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readContentDir, loadContent } from '../src/cli/content.mjs';
import { checkContentOf } from '../src/cli/cli.mjs';
import * as render from '../src/render/render.js';
import { contentFromFiles, syncedFile, pageFile } from '../src/render/files.js';
import { checkContent, syncedRefProblems, syncedUsers } from '../src/render/validate.js';
import { newSection, newWidget } from '../src/render/layout/index.js';
import { SITE_A } from './fixtures/index.mjs';

const base = readContentDir(SITE_A);
const taken = new Set();
const textWidget = (text) => {
  const w = newWidget('text', taken);
  w.body = [{ style: 'title', text: [{ t: text }] }];
  return w;
};
const syncedDoc = (text) => ({
  version: 1,
  kind: 'synced',
  name: 'Closing band',
  sections: [newSection(taken, [textWidget(text)])],
});
const ID = 'sy-band';
const HOME = pageFile('home');

/** The fixture files with synced section ID and a reference to it on home and on about. */
function siteWith(text = 'Say hello', refs = {}) {
  const files = structuredClone(base);
  files[syncedFile(ID)] = syncedDoc(text);
  const homeFile = Object.keys(files).find((f) => /pages\/index\.json$/.test(f)) || HOME;
  const aboutFile = Object.keys(files).find((f) => /pages\/about\/index\.json$/.test(f));
  files[homeFile].sections.push({ id: 'sec-rhom', synced: ID, ...refs.home });
  files[aboutFile].sections.push({ id: 'sec-rabt', synced: ID, ...refs.about });
  return { files, homeFile, aboutFile };
}
const contentOf = (files) => ({ ...loadContent(SITE_A), ...contentFromFiles(files) });
const bodyOf = (content, pathName, opts) =>
  render.renderRoute(
    render.getRoutes(content).find((r) => r.path === pathName),
    content,
    opts,
  ).body;

test('a synced section shows on every page that has it, and one edit changes them all', () => {
  const { files } = siteWith('Say hello');
  const content = contentOf(files);
  for (const p of ['/', '/about/']) assert.match(bodyOf(content, p), /Say hello/, p);
  files[syncedFile(ID)].sections[0].widgets[0].body[0].text[0].t = 'Come visit';
  const edited = contentOf(files);
  for (const p of ['/', '/about/']) {
    assert.match(bodyOf(edited, p), /Come visit/, p);
    assert.doesNotMatch(bodyOf(edited, p), /Say hello/, p);
  }
});

test('a synced section hidden on one page still shows on the others', () => {
  const { files } = siteWith('Say hello', { about: { enabled: false } });
  const content = contentOf(files);
  assert.match(bodyOf(content, '/'), /Say hello/);
  assert.doesNotMatch(bodyOf(content, '/about/'), /Say hello/);
});

test('in the editor a synced section on a page is locked: nothing in it can be picked or edited', () => {
  const { files } = siteWith('Say hello');
  const body = bodyOf(contentOf(files), '/', { editable: true });
  const at = body.indexOf('data-synced="sy-band"');
  assert.ok(at > 0, 'the section says which synced section it is');
  const sec = body.slice(body.lastIndexOf('<section', at), body.indexOf('</section>', at));
  assert.match(sec, /data-sec="sec-rhom"/);
  assert.match(sec, /Say hello/);
  assert.doesNotMatch(sec, /data-widget=|data-edit=/);
  // the page's own sections stay editable
  assert.match(body.slice(0, body.lastIndexOf('<section', at)), /data-widget=/);
});

test('a page whose synced section is gone renders without it, with a warning', (t) => {
  const { files } = siteWith('Say hello');
  delete files[syncedFile(ID)];
  const warn = t.mock.method(console, 'warn', () => {});
  const content = contentOf(files);
  assert.doesNotMatch(bodyOf(content, '/'), /Say hello/);
  assert.ok(
    warn.mock.calls.some((c) => /synced section "sy-band" is missing/.test(c.arguments[0])),
  );
});

test('check: a synced section file is one named section', () => {
  const file = syncedFile(ID);
  assert.deepEqual(checkContent(file, syncedDoc('Hi')), []);
  const two = syncedDoc('Hi');
  two.sections.push(newSection(taken, [textWidget('x')]));
  assert.match(checkContent(file, two).join(), /exactly one section/);
  assert.match(
    checkContent(file, { ...syncedDoc('Hi'), name: ' ' }).join(),
    /"name" must be a text/,
  );
  assert.match(
    checkContent(file, { ...syncedDoc('Hi'), kind: 'page' }).join(),
    /"kind" must be "synced"/,
  );
});

test('check: a reference on a page has only id, synced and enabled, and is there once', () => {
  const { files, homeFile } = siteWith();
  const page = files[homeFile];
  assert.deepEqual(checkContent(homeFile, page), []);
  const extra = structuredClone(page);
  extra.sections.at(-1).widgets = [];
  assert.match(checkContent(homeFile, extra).join(), /"widgets" must be left out: .*Detach/);
  const twice = structuredClone(page);
  twice.sections.push({ id: 'sec-rtwo', synced: ID });
  assert.match(
    checkContent(homeFile, twice).join(),
    /synced section "sy-band" is on this page twice/,
  );
  const bad = structuredClone(page);
  bad.sections.at(-1).synced = 'band';
  assert.match(checkContent(homeFile, bad).join(), /"synced" must be a synced section id/);
});

test('check: a reference to a synced section that does not exist names the page and the id', async () => {
  const { files, homeFile } = siteWith();
  delete files[syncedFile(ID)];
  const problems = syncedRefProblems(files);
  assert.equal(problems.length, 2); // home and about
  assert.ok(
    problems.some((p) => p.startsWith(`content/en/${homeFile}: section `)) &&
      problems.every((p) => /: section \d+: synced section "sy-band" does not exist$/.test(p)),
    problems.join('\n'),
  );
  // and `ewcms check` reports it
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ewcms-synced-'));
  fs.cpSync(path.join(SITE_A, 'content'), path.join(root, 'content'), { recursive: true });
  const abs = path.join(root, 'content', 'en', 'pages', 'index.json');
  const home = JSON.parse(fs.readFileSync(abs, 'utf8'));
  home.sections.push({ id: 'sec-rhom', synced: 'sy-gone' });
  fs.writeFileSync(abs, JSON.stringify(home));
  const checked = await checkContentOf(root);
  assert.equal(checked.length, 1);
  assert.match(
    checked[0],
    /pages\/index\.json: section \d+: synced section "sy-gone" does not exist/,
  );
});

test('the pages that use a synced section', () => {
  const { files, homeFile, aboutFile } = siteWith();
  assert.deepEqual(syncedUsers(files, ID), [homeFile, aboutFile].sort());
  assert.deepEqual(syncedUsers(files, 'sy-none'), []);
});

test('only files.js resolveSynced expands references (nothing else reads a synced file into a page)', () => {
  const src = path.join(import.meta.dirname, '..', 'src');
  const offenders = [];
  for (const f of fs.readdirSync(src, { recursive: true })) {
    if (!/\.(m?js|svelte)$/.test(f) || f === path.join('render', 'files.js')) continue;
    const text = fs.readFileSync(path.join(src, f), 'utf8');
    // indexing the synced sections by a reference's id: content.synced[ref.synced] and the like
    if (/\bsynced\s*\??\.?\[[^\]]*\.synced\b/.test(text)) offenders.push(f);
  }
  assert.deepEqual(offenders, []);
});

// ---------------------------------------------------------------- editor actions
import { createStore } from '../src/editor/store.js';
import {
  addSyncedSection,
  detachSynced,
  duplicateSection,
  makeSynced,
  syncedDocOf,
} from '../src/editor/layout-ops.js';
import { renderOp, syncedOp } from '../src/editor/server/editor-server.mjs';

const P = 'pages/index.json';
const Q = 'pages/about/index.json';
const pageWith = (...sections) => ({ version: 1, kind: 'page', id: 'pag-home', sections });
const band = () => ({
  id: 'sec-band',
  enabled: false,
  widgets: [
    { id: 'wdg-aaaa', type: 'text', layout: { base: { col: 1, span: 10, row: 1 } } },
    {
      id: 'wdg-bbbb',
      type: 'text',
      layout: { base: { col: 1, span: 10, row: 4, link: { to: 'wdg-aaaa', gap: 1 } } },
    },
  ],
});

test('Make synced: the section becomes a reference in its place (Hide kept), one undo step', () => {
  const store = createStore();
  store.load({ [P]: pageWith({ id: 'sec-intr', widgets: [] }, band()) });
  const doc = syncedDocOf(store, P, 1, '  Closing band ');
  assert.equal(doc.name, 'Closing band');
  assert.equal(doc.sections[0].enabled, undefined); // hidden is per page, not the synced section's
  assert.deepEqual(checkContent(syncedFile('sy-band'), { version: 1, ...doc }), []);
  store.files({ [syncedFile('sy-band')]: { version: 1, ...doc } });
  makeSynced(store, P, 1, 'sy-band');
  assert.deepEqual(store.get(P, '/sections/1'), {
    id: 'sec-band',
    synced: 'sy-band',
    enabled: false,
  });
  assert.deepEqual(checkContent(P, store.get(P, '')), []);
  store.undo();
  assert.deepEqual(store.get(P, '/sections/1'), band());
});

test('Add section adds a synced section again on another page; Duplicate does not copy one', () => {
  const store = createStore();
  store.load({ [P]: pageWith({ id: 'sec-band', synced: 'sy-band' }), [Q]: pageWith() });
  addSyncedSection(store, Q, 'sy-band');
  const [ref] = store.get(Q, '/sections');
  assert.equal(ref.synced, 'sy-band');
  assert.match(ref.id, /^sec-[a-z0-9]{4}$/);
  assert.equal(duplicateSection(store, P, 0), false);
  assert.equal(store.get(P, '/sections').length, 1);
});

test('Detach: a local copy with new ids (links follow), the synced one untouched, one undo step', () => {
  const store = createStore();
  const own = { ...band(), enabled: undefined };
  delete own.enabled;
  store.load({
    [P]: pageWith({ id: 'sec-rhom', synced: 'sy-band', enabled: false }),
    [syncedFile('sy-band')]: { version: 1, kind: 'synced', name: 'Closing band', sections: [own] },
  });
  detachSynced(store, P, 0);
  const [copy] = store.get(P, '/sections');
  assert.equal(copy.synced, undefined);
  assert.equal(copy.enabled, false);
  assert.notEqual(copy.id, 'sec-band');
  const [a, b] = copy.widgets;
  assert.ok(!['wdg-aaaa', 'wdg-bbbb'].includes(a.id) && !['wdg-aaaa', 'wdg-bbbb'].includes(b.id));
  assert.equal(b.layout.base.link.to, a.id);
  assert.deepEqual(checkContent(P, store.get(P, '')), []);
  assert.deepEqual(store.get(syncedFile('sy-band'), '/sections/0'), own);
  store.undo();
  assert.deepEqual(store.get(P, '/sections/0'), {
    id: 'sec-rhom',
    synced: 'sy-band',
    enabled: false,
  });
});

test('the server makes synced section files, and deletes one only when no page shows it', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ewcms-synced-op-'));
  fs.cpSync(path.join(SITE_A, 'content'), path.join(root, 'content'), { recursive: true });
  const doc = {
    kind: 'synced',
    name: 'Closing band',
    sections: [{ ...band(), enabled: undefined }],
  };
  delete doc.sections[0].enabled;
  const added = syncedOp(root, { op: 'add', data: doc }).body;
  assert.ok(added.ok);
  assert.match(added.id, /^sy-[a-z0-9]{4}$/);
  assert.equal(added.file, syncedFile(added.id));
  assert.ok(fs.existsSync(path.join(root, 'content', 'en', added.file)));
  assert.equal(readContentDir(root)[added.file].name, 'Closing band');
  // a bad one is not written
  assert.equal(syncedOp(root, { op: 'add', data: { ...doc, sections: [] } }).status, 400);
  // in use: blocked, naming the page
  const abs = path.join(root, 'content', 'en', 'pages', 'about', 'index.json');
  const about = JSON.parse(fs.readFileSync(abs, 'utf8'));
  about.sections.push({ id: 'sec-rabt', synced: added.id });
  fs.writeFileSync(abs, JSON.stringify(about));
  const blocked = syncedOp(root, { op: 'delete', id: added.id });
  assert.equal(blocked.status, 409);
  assert.match(blocked.body.error, /pages\/about\/index\.json/);
  assert.ok(fs.existsSync(path.join(root, 'content', 'en', added.file)));
  // not in use: gone
  about.sections.pop();
  fs.writeFileSync(abs, JSON.stringify(about));
  assert.deepEqual(syncedOp(root, { op: 'delete', id: added.id }).body.removed, [added.file]);
  assert.ok(!fs.existsSync(path.join(root, 'content', 'en', added.file)));
});

test("a synced section's own view: its one section, picked and edited as its own file", () => {
  const { files } = siteWith('Say hello');
  const content = contentOf(files);
  const { syncedPreview, syncedOfPath } = render;
  assert.equal(syncedOfPath('/__synced/sy-band/'), 'sy-band');
  assert.equal(syncedOfPath('/__synced/nope/'), '');
  const view = syncedPreview(content, 'sy-band');
  const { body } = render.renderRoute(view.route, view.content, { editable: true });
  assert.match(body, /data-page-file="synced\/sy-band\.json"/);
  assert.match(body, /Say hello/);
  assert.match(body, /data-widget="wdg-/); // editable here, unlike on a page
  assert.doesNotMatch(body, /data-synced=/);
  // the editor's section render (POST /__editor/render) from its edited copy
  const data = structuredClone(files[syncedFile(ID)]);
  data.sections[0].widgets[0].body[0].text[0].t = 'Edited';
  const res = renderOp(
    render,
    SITE_A,
    {},
    {
      path: '/__synced/sy-band/',
      file: syncedFile(ID),
      data,
      ids: [data.sections[0].id],
    },
  );
  // (the fixture site has no sy-band on disk: the view is made from the edited copy)
  assert.equal(res.status, 200, res.body.error);
  assert.match(res.body.html[data.sections[0].id], /Edited/);
});

test('in the editor a locked synced section keeps its widgets out of "Outside the widgets"', () => {
  const { files } = siteWith('Say hello');
  const body = bodyOf(contentOf(files), '/about/', { editable: true });
  const at = body.indexOf('data-synced="sy-band"');
  const sec = body.slice(body.lastIndexOf('<section', at), body.indexOf('</section>', at));
  // locked: no widget markers (nothing picked), yet the section is marked synced, which the
  // Sections tab's "Outside the widgets" reads (SectionsList.svelte)
  assert.doesNotMatch(sec, /data-widget=/);
  const list = fs.readFileSync(new URL('../src/editor/svelte/SectionsList.svelte', import.meta.url), 'utf8');
  assert.match(list, /!it\.el\.closest\('\[data-widget\]'\) && !it\.el\.closest\('\[data-synced\]'\)/);
});
