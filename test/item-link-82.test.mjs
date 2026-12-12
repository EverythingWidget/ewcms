// #82 (moved from item-link-82.browser): the template Button's settings. There is no "Opens the
// item's page" switch; the Link picker offers Item's link, and the help under it follows the choice.
// The real TemplateWidgetFields is mounted on fixture site-b with a Card template.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../src/editor/store.js';
import { loadContent, readContentDir } from '../src/cli/content.mjs';
import { cloneTemplate } from '../src/widgets/list/presets.js';
import { templateFile } from '../src/render/files.js';
import { SITE_B } from './helpers/toolbar-mount.mjs';
import { cleanup, document, load, loadModule, window } from './helpers/dom.mjs';

after(cleanup);

async function mountButtonFields() {
  const tpl = cloneTemplate(loadContent(SITE_B), 'people', 'preset:card');
  const widgets = tpl.sections[0].widgets;
  widgets.push({
    id: 'wdg-view',
    type: 'button',
    role: 'button',
    label: 'View',
    layout: { base: { col: 1, span: 40, link: { to: widgets.at(-1).id, gap: 3 } } },
    config: {},
    itemLink: true,
  });
  tpl.preview = { from: 'people', columns: 3 };
  const file = templateFile('tpl-card');
  const store = createStore();
  store.load({ ...readContentDir(SITE_B), [file]: tpl });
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
  const { Component, mount, flushSync } = await load('templates/TemplateWidgetFields.svelte');
  const target = document.createElement('div');
  document.body.append(target);
  mount(Component, { target, props: { live, bridge: null, file, j: widgets.length - 1 } });
  flushSync();
  const click = (el) => {
    el.dispatchEvent(new window.Event('click', { bubbles: true, cancelable: true }));
    flushSync();
  };
  return { target, store, file, click, flushSync };
}

const linkField = (t) => t.target.querySelector('[data-edit$="/config/link"]');
const picker = (t) => linkField(t).querySelector('[role=combobox]');
const words = (el) => el.textContent.replace(/\s+/g, ' ').trim();
// the Link picker opens a list of options; picking one stores it
const pick = (t, label) => {
  t.click(picker(t));
  const option = [...document.querySelectorAll('[role=option]')].find((o) => words(o).includes(label));
  t.click(option);
};

test("the template Button has no \"Opens the item's page\" switch; the Link picker offers Item's link and the help follows it", async () => {
  const t = await mountButtonFields();
  assert.equal(t.target.querySelectorAll('[role=switch], input[type=checkbox]').length, 0, 'no switch in the Button settings');
  assert.equal(picker(t).disabled || picker(t).getAttribute('aria-disabled') === 'true', false, 'the Link picker stays on');
  assert.equal(words(linkField(t)), 'Link Item’s link It opens the item’s page');

  pick(t, 'None');
  assert.equal(words(linkField(t)), 'Link Property A property: {url}');

  pick(t, 'Item’s link');
  assert.equal(words(linkField(t)), 'Link Item’s link It opens the item’s page');
  assert.equal(t.store.current[t.file].sections[0].widgets.at(-1).itemLink, true, 'picked again: the Button uses the item’s link');
});
