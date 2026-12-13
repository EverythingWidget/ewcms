// One name per thing in the editor's labels, read from the labels the real components show.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load, loadModule } from './helpers/dom.mjs';
import { mountToolbar, SITE_B } from './helpers/toolbar-mount.mjs';
import { readContentDir } from '../src/cli/content.mjs';
import { createStore } from '../src/editor/store.js';

after(cleanup);

const names = (root) =>
  [...root.querySelectorAll('button, [aria-label]')].flatMap((b) => [
    b.getAttribute('aria-label'),
    b.textContent.trim(),
  ]);

test('names: Auto height in the toolbar, Edit text on the widget', async () => {
  const t = await mountToolbar({ path: '/about/', id: 'wdg-ab7l' });
  assert.ok(names(t.target).includes('Auto height'), names(t.target).join(' | '));
  assert.ok(names(t.target).includes('Edit text'), names(t.target).join(' | '));
});

test('names: the template editor is called Templates', async () => {
  const store = createStore();
  store.load(readContentDir(SITE_B));
  const { createLive } = await loadModule('state/live.svelte.js');
  const live = createLive(store);
  const { Component, mount, flushSync } = await load('templates/TemplateActions.svelte');
  const target = document.createElement('div');
  document.body.append(target);
  mount(Component, {
    target,
    props: { live, file: 'pages/pag-home.json', templateId: 'tpl-aaaa', setTemplate: () => {} },
  });
  flushSync();
  const titles = [...target.querySelectorAll('[title]')].map((b) => b.getAttribute('title'));
  assert.ok(
    titles.some((x) => /template editor \(Templates\)/.test(x)),
    titles.join(' | '),
  );
});
