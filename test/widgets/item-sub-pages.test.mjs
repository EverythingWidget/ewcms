import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { readContentDir } from '../../src/cli/content.mjs';
import { buildRoutes } from '../../src/render/content/routes.js';
import { renderRoute, referenceChecks } from '../../src/render/render.js';
import { newWidget, newSection, renderSections } from '../../src/render/layout/index.js';
import { hrefOf, linkProblem } from '../../src/render/hrefs.js';
import { routeChecks, checkItemTemplate } from '../../src/render/check/validate.js';
import { collectProblems } from '../../src/render/warn.js';
import { contentFromFiles, ROUTES, pageFileOf, templateFile } from '../../src/render/content/files.js';
import { cloneTemplate } from '../../src/widgets/list/presets.js';
import { createStore } from '../../src/editor/store.js';
import { template } from '../helpers/grid-helper.mjs';
import { SITE_A } from '../fixtures/index.mjs';
import { SITE_B } from '../helpers/toolbar-mount.mjs';
import { cleanup, document, load, loadModule, window } from '../helpers/dom.mjs';

after(cleanup);

function filesWithSubPage(dir = SITE_A, { subSlug = '/photography/people/[person]/projects/', subPid = 'pag-proj', subTitle = 'Projects' } = {}) {
  const files = structuredClone(readContentDir(dir));
  files[ROUTES] = {
    ...files[ROUTES],
    routes: {
      ...files[ROUTES].routes,
      [subSlug]: subPid,
    },
  };
  files[pageFileOf(subPid)] = {
    version: 1,
    kind: 'page',
    id: subPid,
    meta: { title: subTitle },
    sections: [
      {
        id: 'sec-sub1',
        widgets: [
          {
            id: 'wdg-sub1',
            type: 'text',
            body: [{ style: 'title', text: [{ t: `${subTitle}: ` }, { property: 'title' }] }],
            source: {
              mode: 'url',
              where: { op: 'and', rules: [{ property: 'id', param: 'person' }] },
            },
          },
        ],
      },
    ],
  };
  return files;
}

function renderListItems(content, source, tplId = 'tpl-btn1') {
  const { routes } = buildRoutes(content);
  const page = routes.find((r) => r.path === '/about/');
  const ids = new Set();
  const w = newWidget('list', ids);
  const widget = {
    ...w,
    config: { ...w.config, template: tplId },
    source: { mode: 'all', from: source },
  };
  const html = renderSections(
    { ...content, route: page, routes, curtains: {} },
    page,
    'pages/pag-test.json',
    [newSection(ids, [widget])],
  );
  const { document: doc } = parseHTML(`<!doctype html><body>${html}</body>`);
  return [...doc.querySelectorAll('[data-list-item]')];
}

test('fixed sub-page under [param] builds one page per item with that item in scope', () => {
  const files = filesWithSubPage(SITE_A);
  const content = contentFromFiles(files);
  const { routes, warnings } = buildRoutes(content);
  assert.deepEqual(warnings, []);

  const people = content.sources.people;
  const subRoutes = routes.filter((r) => r.pid === 'pag-proj');
  assert.equal(subRoutes.length, people.length);

  for (const person of people) {
    const r = subRoutes.find((x) => x.path === `/photography/people/${person.id}/projects/`);
    assert.ok(r, `missing sub-page route for ${person.id}`);
    assert.equal(r.source, 'people');
    assert.equal(r.params.person, person.id);
    const { body: html } = renderRoute(r, { ...content, routes });
    assert.ok(html.includes(person.title), `sub-page for ${person.id} should show ${person.title}`);
  }
});

test('Button with Item’s link + Sub-page resolves each card to that item’s sub-page while card links to item page', () => {
  const files = filesWithSubPage(SITE_A);
  const content = {
    ...contentFromFiles(files),
    templates: {
      'tpl-btn1': template({
        name: 'Card with sub',
        clickable: true,
        widgets: [
          { id: 'wdg-t001', type: 'text', role: 'title', body: [{ style: 'heading', text: [{ property: 'title' }] }] },
          { id: 'wdg-b001', type: 'button', label: 'Projects', itemLink: true, sub: 'pag-proj', config: {} },
        ],
      }),
    },
  };
  const cards = renderListItems(content, 'people');
  const people = content.sources.people;
  assert.equal(cards.length, people.length);
  for (let i = 0; i < people.length; i++) {
    const id = people[i].id;
    const links = [...cards[i].querySelectorAll('a')].map((a) => a.getAttribute('href'));
    assert.ok(links.includes(`/photography/people/${id}/`), links.join(', '));
    assert.ok(links.includes(`/photography/people/${id}/projects/`), links.join(', '));
  }
});

test('renaming the sub-page or parent route updates every Button URL with no template edit', () => {
  const files = filesWithSubPage(SITE_A);
  const tpl = template({
    name: 'Sub link',
    clickable: false,
    widgets: [{ id: 'wdg-b001', type: 'button', label: 'Projects', itemLink: true, sub: 'pag-proj', config: {} }],
  });

  const renamedSub = structuredClone(files);
  delete renamedSub[ROUTES].routes['/photography/people/[person]/projects/'];
  renamedSub[ROUTES].routes['/photography/people/[person]/work/'] = 'pag-proj';
  const contentSub = { ...contentFromFiles(renamedSub), templates: { 'tpl-btn1': tpl } };
  const hrefsSub = renderListItems(contentSub, 'people').map((li) =>
    li.querySelector('a')?.getAttribute('href'),
  );
  assert.ok(hrefsSub.length > 0);
  for (const h of hrefsSub) assert.match(h, /^\/photography\/people\/[^/]+\/work\/$/);

  const renamedParent = structuredClone(renamedSub);
  const parentRoute = renamedParent[ROUTES].routes['/photography/people/[person]/'];
  delete renamedParent[ROUTES].routes['/photography/people/[person]/'];
  delete renamedParent[ROUTES].routes['/photography/people/[person]/work/'];
  renamedParent[ROUTES].routes['/team/[person]/'] = parentRoute;
  renamedParent[ROUTES].routes['/team/[person]/work/'] = 'pag-proj';
  const contentParent = { ...contentFromFiles(renamedParent), templates: { 'tpl-btn1': tpl } };
  const hrefsParent = renderListItems(contentParent, 'people').map((li) =>
    li.querySelector('a')?.getAttribute('href'),
  );
  assert.ok(hrefsParent.length > 0);
  for (const h of hrefsParent) assert.match(h, /^\/team\/[^/]+\/work\/$/);
});

test('deleted or invalid sub-page: linkProblem, template check, routeChecks warn and render produces # with build warning', () => {
  assert.equal(linkProblem({ item: { source: 'people', id: 'noor-vermeer' }, sub: 'pag-proj' }), null);
  assert.match(linkProblem({ item: { source: 'people', id: 'noor-vermeer' }, sub: 'bad' }), /"sub" must be/);
  assert.match(linkProblem({ page: 'pag-lyos', sub: 'pag-proj' }), /"sub" is only for an "item" link/);

  const badTpl = template({
    name: 'Bad sub',
    widgets: [{ id: 'wdg-b001', type: 'button', label: 'Go', itemLink: true, sub: 'not-a-page', config: {} }],
  });
  assert.ok(checkItemTemplate(badTpl).some((p) => p.includes('sub')));

  const subWithoutItemLink = template({
    name: 'Sub without itemLink',
    widgets: [{ id: 'wdg-b001', type: 'button', label: 'Go', sub: 'pag-proj', config: {} }],
  });
  assert.ok(checkItemTemplate(subWithoutItemLink).some((p) => p.includes('sub')));

  const files = structuredClone(readContentDir(SITE_A));
  files[templateFile('tpl-bad1')] = template({
    name: 'Broken sub',
    clickable: false,
    preview: { from: 'people' },
    widgets: [{ id: 'wdg-b001', type: 'button', label: 'Projects', itemLink: true, sub: 'pag-gone', config: {} }],
  });
  const checked = routeChecks(files);
  assert.ok(checked.warnings.some((w) => w.includes('pag-gone')), checked.warnings.join('\n'));

  const content = contentFromFiles(files);
  const { routes } = buildRoutes(content);
  let href = '';
  const probs = collectProblems(() => {
    href = hrefOf(
      { ...content, routes },
      { item: { source: 'people', id: content.sources.people[0].id }, sub: 'pag-gone' },
      'a button',
    );
  });
  assert.equal(href, '#');
  assert.ok(probs.some((p) => p.includes('pag-gone')), probs.join('\n'));

  const cards = [];
  const listProbs = collectProblems(() => {
    cards.push(...renderListItems(content, 'people', 'tpl-bad1'));
  });
  assert.ok(cards.length > 0);
  assert.equal(cards[0].querySelector('a')?.getAttribute('href'), '#');
  assert.ok(listProbs.some((p) => p.includes('pag-gone')), listProbs.join('\n'));

  const orphanFiles = structuredClone(readContentDir(SITE_A));
  orphanFiles[ROUTES].routes['/missing/[person]/projects/'] = 'pag-orph';
  orphanFiles[pageFileOf('pag-orph')] = { version: 1, kind: 'page', id: 'pag-orph', sections: [] };
  const orphanCheck = routeChecks(orphanFiles);
  assert.ok(orphanCheck.problems.some((p) => p.includes('no parent page')), orphanCheck.problems.join('\n'));

  const refCheckFiles = filesWithSubPage(SITE_A);
  const refProbs = referenceChecks(contentFromFiles(refCheckFiles)).filter((p) => !p.includes('is not in media/'));
  assert.deepEqual(refProbs, []);
});

test('TemplateWidgetFields: Sub-page dropdown lists fixed pages under item page, writes sub, and clears when leaving Item’s link', async () => {
  const files = filesWithSubPage(SITE_B, {
    subSlug: '/photography/people/[person]/projects/',
    subPid: 'pag-proj',
    subTitle: 'Projects',
  });
  const tpl = cloneTemplate(contentFromFiles(files), 'people', 'preset:card');
  const widgets = tpl.sections[0].widgets;
  widgets.push({
    id: 'wdg-view',
    type: 'button',
    role: 'button',
    label: 'Projects',
    layout: { base: { col: 1, span: 40, link: { to: widgets.at(-1).id, gap: 3 } } },
    config: {},
    itemLink: true,
  });
  tpl.preview = { from: 'people', columns: 3 };
  const file = templateFile('tpl-card');
  const store = createStore();
  store.load({ ...files, [file]: tpl });
  const { createLive } = await loadModule('state/live.svelte.js');
  const live = createLive(store);
  Object.assign(globalThis, {
    innerWidth: 1280,
    innerHeight: 844,
    addEventListener: window.addEventListener.bind(window),
    removeEventListener: window.removeEventListener.bind(window),
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    CSS: { escape: (s) => s },
  });
  window.HTMLElement.prototype.scrollIntoView ??= () => {};
  const { Component, mount, flushSync } = await load('templates/TemplateWidgetFields.svelte');
  const target = document.createElement('div');
  document.body.append(target);
  mount(Component, { target, props: { live, bridge: null, file, j: widgets.length - 1 } });
  flushSync();

  const click = (el) => {
    el.dispatchEvent(new window.Event('click', { bubbles: true, cancelable: true }));
    flushSync();
  };
  const words = (el) => el.textContent.replace(/\s+/g, ' ').trim();

  const subField = target.querySelector('[data-edit$="/sub"]');
  assert.ok(subField, 'Sub-page field should be shown when Item’s link is active');
  const subPicker = subField.querySelector('[role=combobox]');
  click(subPicker);
  const projOpt = [...document.querySelectorAll('[role=option]')].find((o) => words(o).includes('Projects'));
  assert.ok(projOpt, 'Projects sub-page should be listed');
  click(projOpt);
  assert.equal(store.current[file].sections[0].widgets.at(-1).sub, 'pag-proj');

  const linkPicker = target.querySelector('[data-edit$="/config/link"] [role=combobox]');
  click(linkPicker);
  const noneOpt = [...document.querySelectorAll('[role=option]')].find((o) => words(o).includes('None'));
  click(noneOpt);
  assert.equal(store.current[file].sections[0].widgets.at(-1).sub, undefined);
  assert.equal(target.querySelector('[data-edit$="/sub"]'), null);
});

test('AddPageDialog: typing people/[person]/projects hides In the menu, skips Source picker, and inherits parent source', async () => {
  const store = createStore();
  store.load(readContentDir(SITE_B));
  const { createLive } = await loadModule('state/live.svelte.js');
  const live = createLive(store);
  const calls = [];
  const actions = {
    pagesOp: async (payload) => {
      calls.push(payload);
      return { id: 'pag-new1' };
    },
  };
  const { Component, mount, flushSync } = await load('dialogs/AddPageDialog.svelte');
  const target = document.createElement('div');
  document.body.append(target);
  mount(Component, { target, props: { live, actions } });
  flushSync();

  const inputs = [...target.querySelectorAll('input')];
  const titleInput = inputs[0];
  const slugInput = inputs[1];
  titleInput.value = 'Projects';
  titleInput.dispatchEvent(new window.Event('input', { bubbles: true }));
  flushSync();
  slugInput.value = 'photography/people/[person]/projects';
  slugInput.dispatchEvent(new window.Event('input', { bubbles: true }));
  flushSync();

  const text = target.textContent.replace(/\s+/g, ' ');
  assert.ok(!text.includes('In the menu'), 'In the menu should be hidden for sub-page under [param]');
  assert.ok(!text.includes('The list its [param] is looked up in'), 'Source picker should not show for fixed sub-page');
  assert.match(text, /One page per item of people: \/photography\/people\/\[person\]\/projects\//);
});
