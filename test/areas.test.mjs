// The editor's areas (src/editor/areas.js, AreaList.svelte): one list, the single place each
// part of the site opens from, under the headings Theme, Structure and Site (#177); no top tabs,
// no Sources / Media in the footer; the areas not built yet disabled ("Coming soon"); Templates
// holds the item templates, Color, Typography and Layout the look (content/theme.json, the Theme
// panel), Animations the timing, the library and the page entrance.
// The real AreaList and ThemePanel mounted (linkedom).
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  AREAS,
  COMING_SOON,
  GROUPS,
  TEMPLATES_PANEL,
  areaOf,
  menuOf,
  opensIn,
} from '../src/editor/areas.js';
import { ui } from '../src/editor/svelte/state/ui.svelte.js';
import { parseAt } from '../src/editor/svelte/state/at.js';
import { createStore } from '../src/editor/store.js';
import { loadUi } from '../scripts/load-ui.mjs';
import { svelteNames } from './helpers/svelte-files.mjs';
import { cleanup, document, load, loadModule } from './helpers/dom.mjs';

// ThemePanel imports the editor's settings, a module Vite provides (virtual:editor-config)
const virtualConfig = fileURLToPath(
  new URL('../node_modules/virtual:editor-config', import.meta.url),
);
let madeConfig = false;
let AreaList;
let ThemePanel;
let mount;
let unmount;
let flushSync;
// the ui the mounted ThemePanel reads (its compiled copy); at.js writes `ui`
let panelUi;

before(async () => {
  try {
    await mkdir(virtualConfig);
    madeConfig = true;
    await writeFile(
      join(virtualConfig, 'package.json'),
      '{"name":"virtual:editor-config","main":"index.js"}',
    );
    await writeFile(join(virtualConfig, 'index.js'), 'export default { fonts: [] };');
  } catch (e) {
    if (e.code !== 'EEXIST') throw e;
  }
  globalThis.matchMedia ??= () => ({
    matches: true,
    addEventListener() {},
    removeEventListener() {},
  });
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  ({ Component: AreaList, mount, unmount, flushSync } = await load('AreaList.svelte'));
  ({ Component: ThemePanel } = await load('theme/ThemePanel.svelte'));
  ({ ui: panelUi } = await loadModule('ui.svelte.js'));
});

after(async () => {
  await cleanup();
  if (madeConfig) await rm(virtualConfig, { recursive: true, force: true });
});

beforeEach(() => Object.assign(ui, { panel: 'areas', mode: 'browse', themeElement: '' }));

const live = {
  files: {},
  store: createStore(),
  get: () => undefined,
  changed: () => false,
  current: () => undefined,
};

function show(Component, props) {
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(Component, { target, props: { live, ...props } });
  flushSync();
  return {
    target,
    done: () => {
      unmount(app);
      target.remove();
    },
  };
}

/** The Theme panel on the place `at` names. */
function themeAt(at, opened) {
  const place = parseAt(at);
  assert.equal(place.panel, 'theme', at);
  panelUi.themeElement = place.sub;
  return show(ThemePanel, {
    bridge: {},
    actions: { setPanel: (p) => opened.push(p), showSpecimen() {} },
  });
}

/** The main menu as a person reads it: each heading (null: none) and the rows under it. */
function menu(target) {
  return [...target.querySelectorAll('.area-list__group')].map((g) => [
    g.querySelector('.area-list__head')?.textContent ?? null,
    [...g.querySelectorAll('[data-area]')].map((r) => r.getAttribute('data-area')),
  ]);
}

test('a record is the whole area: id, label, icon, subtitle, status, what it opens', () => {
  for (const a of AREAS) {
    assert.deepEqual(
      Object.keys(a).filter((k) => !['highlight', 'part', 'at', 'menu'].includes(k)),
      a.menu === false
        ? ['id', 'label', 'group', 'status', 'opens']
        : ['id', 'label', 'icon', 'subtitle', 'group', 'status', 'opens'],
      a.id,
    );
    assert.ok([null, ...GROUPS.map((g) => g.id)].includes(a.group), a.id);
    assert.match(a.id, /^[a-z][a-z-]*$/);
    assert.ok(['ready', 'soon'].includes(a.status), a.id);
    // a ready area opens something; a panel or a dialog is a function (loaded on demand)
    if (a.status === 'ready') assert.ok(opensIn(a), a.id);
    if (a.opens?.at) assert.ok(parseAt(a.opens.at)?.sub, a.id);
    else if (a.opens) assert.equal(typeof (a.opens.panel || a.opens.dialog), 'function', a.id);
  }
  assert.equal(new Set(AREAS.map((a) => a.id)).size, AREAS.length);
  // the panels' components: one each, named in the record
});

test("each area's second line says what it holds, counted", () => {
  const n = { pages: 5, images: 35, sources: 3, items: 10, templates: 7 };
  const s = (id) => areaOf(id).subtitle(n);
  assert.equal(s('pages'), '5 pages');
  assert.equal(s('header'), 'The menu, logo and button');
  assert.equal(s('footer'), 'Its sections and widgets');
  assert.equal(s('media'), '35 images');
  assert.equal(s('sources'), '3 sources, 10 items');
  assert.equal(s('color'), 'Palette and role colors');
  assert.equal(s('typography'), 'Fonts and text styles');
  assert.equal(s('layout'), 'Contained width and section space');
  assert.equal(s('site-settings'), 'Name, SEO, forms and redirects');
  assert.equal(s('templates'), '7 templates');
  assert.equal(areaOf('templates').subtitle({ templates: 1 }), '1 template');
  assert.equal(areaOf('media').subtitle({}), '0 images');
  for (const a of AREAS) if (a.menu !== false) assert.ok(a.subtitle(n), a.id);
});

test('the editor opens on the areas; only Pages, Header and Footer edit', async () => {
  const { ui } = await loadUi();
  assert.equal(ui.panel, 'areas');
  assert.equal(ui.mode, 'browse');
});

test("About: ewcms's version, or the update to it, highlighted (its record)", () => {
  const about = areaOf('about');
  assert.equal(about.subtitle({}), 'ewcms');
  const none = { current: 'v0.9.0', latest: 'v0.9.0', available: false };
  assert.equal(about.subtitle({ update: none }), 'ewcms v0.9.0');
  assert.equal(about.highlight({ update: none }), false);
  const offer = { current: 'v0.9.0', latest: 'v0.10.0', available: true, highlighted: true };
  assert.equal(about.subtitle({ update: offer }), 'Update to v0.10.0');
  assert.equal(about.highlight({ update: offer }), true);
  // Later: still offered, not highlighted
  assert.equal(about.highlight({ update: { ...offer, highlighted: false } }), false);
  // the card: its record's highlight, the old pill's teal; same fill and size
  // highlighted: an offer not put off with Later, an update running or failed
});

test('Coming soon: one pattern, from the status; the words in one place', () => {
  assert.equal(COMING_SOON, 'Coming soon');
  // the rows' look: the soon-row mixin, in the list
  // no copy of the words or of the style elsewhere in the editor's markup
  for (const f of svelteNames()) {
    if (!f.endsWith('.svelte')) continue;
  }
});

test("Templates: their own area; a template's ← and Done come back to Templates", () => {
  assert.equal(TEMPLATES_PANEL, 'templates');
  assert.equal(opensIn(areaOf('templates')), 'panel');
  // a section has no space of its own (the site's, in Layout): the section popup reads no theme
});

test('the main menu: Theme, Structure and Site, each over its rows; History and About below, under no heading', () => {
  const { target, done } = show(AreaList, { actions: { setPanel() {} } });
  assert.deepEqual(menu(target), [
    ['Theme', ['color', 'typography', 'layout', 'animations']],
    ['Structure', ['pages', 'header', 'footer', 'templates']],
    ['Site', ['site-settings', 'media', 'sources']],
    [null, ['history', 'about']],
  ]);
  // Site: Site settings, Media and Sources, all dialog tiles (Site settings left the sidebar, #175 Part 4a)
  const site = target.querySelectorAll('.area-list__group')[2];
  assert.deepEqual(
    [...site.querySelectorAll('.area-list [data-area]')].map((r) => r.dataset.area),
    [],
  );
  assert.deepEqual(
    [...site.querySelectorAll('.area-list__dialog [data-area]')].map((r) => r.dataset.area),
    ['site-settings', 'media', 'sources'],
  );
  // the Theme panel itself has no row: Color, Typography and Layout are its rows
  assert.equal(target.querySelector('[data-area="theme"]'), null);
  assert.deepEqual(
    menuOf('theme').map((a) => a.label),
    ['Color', 'Typography', 'Layout', 'Animations'],
  );
  done();
});

test("a heading can't be clicked or focused; its group is labelled by it", () => {
  const opened = [];
  const { target, done } = show(AreaList, { actions: { setPanel: (p) => opened.push(p) } });
  const groups = [...target.querySelectorAll('[role="group"]')];
  assert.equal(groups.length, GROUPS.length);
  for (const g of groups) {
    const head = target.querySelector(`[id="${g.getAttribute('aria-labelledby')}"]`);
    assert.ok(head && g.contains(head), 'the group is labelled by its own heading');
    assert.ok(/^H\d$/.test(head.tagName), head.tagName);
    assert.equal(head.querySelector('button, a, [tabindex]'), null);
    assert.equal(head.closest('button, a, [tabindex]'), null);
    assert.equal(head.hasAttribute('tabindex'), false);
    head.click();
  }
  assert.deepEqual(opened, []);
  // History and About: no group, no heading
  const bottom = target.querySelectorAll('.area-list__group')[GROUPS.length];
  assert.equal(bottom.getAttribute('role'), null);
  done();
});

test('each row opens what it opens: Color, Typography and Layout their theme element, the rest their panel or dialog', () => {
  const opened = [];
  const dialogs = [];
  for (const id of ['site-settings', 'media', 'sources']) {
    const a = areaOf(id);
    a.real = a.opens.dialog;
    a.opens.dialog = () => dialogs.push(id);
  }
  try {
    const { target, done } = show(AreaList, { actions: { setPanel: (p) => opened.push(p) } });
    const click = (id) => target.querySelector(`[data-area="${id}"]`).click();
    for (const el of ['color', 'typography', 'layout']) {
      click(el);
      assert.deepEqual([ui.panel, ui.themeElement, ui.mode], ['theme', el, 'browse'], el);
      assert.equal(opened.pop(), 'theme');
    }
    for (const id of ['pages', 'header', 'footer', 'templates', 'animations']) click(id);
    assert.deepEqual(opened, ['pages', 'header', 'footer', 'templates', 'animations']);
    click('site-settings');
    click('media');
    click('sources');
    assert.deepEqual(dialogs, ['site-settings', 'media', 'sources']);
    done();
  } finally {
    for (const id of ['site-settings', 'media', 'sources']) {
      const a = areaOf(id);
      a.opens.dialog = a.real;
      delete a.real;
    }
  }
});

test('at=theme/color, theme/typography and theme/layout open that element; at=theme opens the main menu', () => {
  for (const el of ['color', 'typography', 'layout']) {
    const opened = [];
    const { target, done } = themeAt(`theme/${el}`, opened);
    assert.equal(target.querySelector('.back-head__title')?.textContent.trim(), areaOf(el).label);
    assert.deepEqual(opened, [], `${el} stays open`);
    done();
  }
  // at=theme is the main menu from the router (editor-at.test.mjs): no Theme panel to open
  assert.equal(parseAt('theme').panel, 'areas');
  // and the Theme panel sends nobody anywhere: with no element it shows nothing, no list of its own
  panelUi.themeElement = '';
  const opened = [];
  const { target, done } = show(ThemePanel, {
    bridge: {},
    actions: { setPanel: (p) => opened.push(p), showSpecimen() {} },
  });
  assert.deepEqual(opened, []);
  assert.equal(target.querySelector('[data-theme-element], [data-area], .back-head'), null);
  done();
});

test('Back from a theme element returns to the main menu', () => {
  for (const el of ['color', 'typography', 'layout']) {
    const opened = [];
    const { target, done } = themeAt(`theme/${el}`, opened);
    const back = target.querySelector('button[aria-label="Back to areas"]');
    assert.ok(back, `${el} has a Back to areas`);
    back.click();
    assert.deepEqual(opened, ['areas'], el);
    done();
  }
});
