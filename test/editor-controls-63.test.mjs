// #63: a delete confirm shows Cancel then Delete and opens with the focus on Cancel (a Pages
// row, a linked page's redirect question, the Sources and Media windows); one panel back arrow
// (BackHead's default icon-only Button); a window's closing button says Close; one Duplicate
// icon (copy); small uppercase headings come from the three heading mixins.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { getRoutes } from '../src/render/routes.js';
import { pageEntries } from '../src/editor/lib/page-entries.js';
import { routed } from './helpers/routed.mjs';
import { cleanup, document, load, loadModule } from './helpers/dom.mjs';

const DIR = 'src/editor/svelte/';
const read = (f) => readFileSync(f, 'utf8');
const svelte = svelteNames().filter((f) => f.endsWith('.svelte'));
const labels = (box) =>
  [...box.querySelectorAll('button')].map((b) => b.textContent.trim()).filter(Boolean);
const focused = () => document.activeElement?.textContent.trim();

let mount;
let unmount;
let flushSync;
let PagesList;
let ui;
before(async () => {
  ({ Component: PagesList, mount, unmount, flushSync } = await load('content/PagesList.svelte'));
  ({ ui } = await loadModule('state/ui.svelte.js'));
  globalThis.CSS ??= { escape: (s) => String(s).replace(/["\\]/g, '\\$&') };
  globalThis.ResizeObserver ??= class {
    observe() {}
    disconnect() {}
  };
});
after(cleanup);

const page = (id, title) => ({
  version: 1,
  kind: 'page',
  id,
  sections: [
    {
      id: 'sec-aaaa',
      widgets: [{ id: 'wdg-aaaa', type: 'text', body: [{ style: 'title', text: [{ t: title }] }] }],
    },
  ],
});
const files = () =>
  routed({
    'site.json': { version: 1, name: 'Site', title: 'Site', url: 'https://example.com' },
    'header.json': { version: 1, header: [{ label: 'About us', page: 'pag-abou' }] },
    home: page('pag-home', 'Home'),
    about: page('pag-abou', 'About'),
    contact: page('pag-cont', 'Contact'),
    404: page('pag-nf00', 'Not found'),
  });

function pagesList() {
  const f = files();
  const routesNow = getRoutes(contentOf(f));
  const live = {
    files: f,
    routes: routesNow,
    sources: [],
    content: contentOf(f),
    get: () => undefined,
    changed: () => false,
    current: (x) => f[x],
    routeOf: (p) => routesNow.find((r) => r.path === p),
    store: { dirtyFiles: () => [], lastStep: () => null },
  };
  ui.pages = pageEntries(f, live.routes);
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(PagesList, { target, props: { live, actions: { pagesOp: async () => null } } });
  flushSync();
  return { target, done: () => (unmount(app), target.remove()) };
}
import { contentFromFiles as contentOf } from '../src/render/files.js';
import { svelteNames } from './helpers/svelte-files.mjs';


for (const [title, sel] of [
  ['Contact', '.pages-list__ask:not(.pages-list__ask--page)'],
  ['About', '.pages-list__ask--page'],
]) {
  test(`Pages list: the ${title} delete confirm shows Cancel then Delete, focus on Cancel`, async () => {
    const list = pagesList();
    list.target.querySelector(`[aria-label="Delete ${title}"]`).click();
    await new Promise((r) => setTimeout(r, 0));
    flushSync();
    const ask = list.target.querySelector(sel);
    assert.ok(ask, 'the confirm is open');
    const btns = labels(ask.querySelector('.pages-list__ask-btns'));
    assert.deepEqual(btns, ['Cancel', 'Delete']);
    assert.equal(focused(), 'Cancel');
    list.done();
  });
}

test('Sources and Media: the item delete confirm shows Cancel then Delete and focuses the first button (Cancel)', () => {
  for (const f of ['dialogs/SourcesDialog.svelte', 'dialogs/MediaDialog.svelte']) {
    const s = read(DIR + f);
    const blocks = [...s.matchAll(/class="confirm[ "][\s\S]*?<\/span>|class="confirm[ "][\s\S]*?<\/div>/g)]
      .map((m) => m[0])
      .filter((b) => />\s*Delete\s*</.test(b));
    assert.ok(blocks.length >= 1, `${f}: a confirm`);
    for (const b of blocks) {
      const cancel = b.search(/>Cancel</);
      const del = b.search(/>\s*Delete\s*</);
      assert.ok(cancel >= 0 && cancel < del, `${f}: Cancel before Delete`);
    }
    assert.match(s, /querySelector\('\.confirm button'\)\?\.focus\(\)/, `${f}: focus first button`);
  }
});

test('one panel back arrow: BackHead’s default icon-only Button; window and popover heads stay ghost', () => {
  const panel = ['shell/BackHead.svelte', 'widgets/ViewTop.svelte', 'animations/AnimEditor.svelte', 'animations/AnimLibrary.svelte'];
  for (const f of svelte) {
    const s = read(DIR + f);
    for (const m of s.matchAll(/<Button\b(?:[^>{]|\{[^}]*\})*>/g)) {
      const tag = m[0];
      if (!tag.includes('icon="arrow-left"')) continue;
      if (panel.includes(f)) assert.doesNotMatch(tag, /variant=/, `${f}: default look`);
      else assert.match(tag, /variant="ghost"/, `${f}: window / popover head stays ghost`);
      if (/\/>\s*$/.test(tag)) continue; // self-closing: icon only
      const after = s.slice(m.index + tag.length, s.indexOf('</Button>', m.index));
      assert.equal(after.trim(), '', `${f}: no visible word next to ←`);
    }
  }
});

test('a window’s closing button says Close, never OK', () => {
  for (const f of svelte) assert.doesNotMatch(read(DIR + f), />\s*OK\s*<\/Button>/, f);
  assert.match(read(DIR + 'dialogs/SaveFailedDialog.svelte'), />Close<\/Button>/);
});

test('one Duplicate icon: copy; clone only marks an item template row', () => {
  for (const f of svelte) {
    const s = read(DIR + f);
    assert.doesNotMatch(s, /icon="clone"/, `${f}: Duplicate uses copy`);
    if (/fa-clone/.test(s)) {
      assert.equal(f, 'content/PagesList.svelte');
      assert.match(s, /\{#if r\.itemTemplate\}<i class="fa-solid fa-clone"/);
    }
  }
});

test('small uppercase headings: three mixins, no hand-written copies; tabs, segments and buttons keep 0.06em', () => {
  const mix = read('src/editor/styles/_mixins.scss');
  const body = (name) => mix.slice(mix.indexOf(`@mixin ${name} {`)).split('}')[0];
  assert.match(body('heading-caps'), /font-size: var\(--fs-sm\);[\s\S]*text-transform: uppercase;/);
  assert.match(body('label-caps'), /font-size: var\(--fs-xs\);[\s\S]*text-transform: uppercase;/);
  assert.match(body('micro-caps'), /font-size: var\(--fs-2xs\);[\s\S]*text-transform: uppercase;/);
  const files = [...svelte.map((f) => DIR + f), 'src/editor/styles/editor.scss'];
  const keep = ['controls/Tabs.svelte', 'controls/SegmentedControl.svelte', 'controls/Button.svelte'];
  for (const f of files) {
    const s = read(f).replace(/<script[\s\S]*?<\/script>/g, '');
    // each uppercase rule uses a mixin, except tabs / segments / buttons and the hex input
    for (const m of s.matchAll(/([^{}]+)\{([^{}]*text-transform: uppercase;[^{}]*)\}/g)) {
      const base = f.split('/').pop();
      if (keep.includes(f.slice(DIR.length)) || /color-picker__hex/.test(m[1]) || base === '_mixins.scss') continue;
      assert.fail(`${f}: hand-written uppercase heading "${m[1].trim().slice(-50)}"`);
    }
  }
});
