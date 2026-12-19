import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadUi } from '../helpers/load-ui.mjs';
import { entryShows } from '../../src/editor/lib/pages.js';


test('previewClicks comes from ui.mode only: browse is visitor, edit arranges', async () => {
  const { ui, previewClicks } = await loadUi();
  assert.equal(ui.mode, 'browse', 'the editor opens in browse');
  for (const panel of ['areas', 'pages', 'theme', 'templates', 'animations']) {
    ui.panel = panel;
    for (const tab of [null, 'sections', 'element-motion']) {
      ui.pageTab = tab;
      ui.mode = 'browse';
      assert.equal(previewClicks(), 'visitor', `${panel} ${tab}`);
      ui.mode = 'edit';
      assert.equal(previewClicks(), 'arrange', `${panel} ${tab}`);
    }
  }
});

test('setMode: browse or edit only, and the preview is told what its clicks did before', async () => {
  const { ui, setMode, hooks } = await loadUi();
  const calls = [];
  hooks.clicks = (before) => calls.push([before, ui.mode]);
  ui.pageTab = 'element-motion';
  setMode('edit');
  setMode('edit');
  setMode('arrange');
  setMode('browse');
  assert.deepEqual(calls, [
    ['visitor', 'edit'],
    ['arrange', 'browse'],
  ]);
  assert.equal(ui.mode, 'browse');
});

test('entryShows: the page entry the preview shows (a page, an item page, a template)', () => {
  assert.equal(entryShows({ kind: 'page', path: '/about/' }, '/about/'), true);
  assert.equal(entryShows({ kind: 'page', path: '/about/' }, '/'), false);
  const people = {
    kind: 'page',
    template: 'people/[person]',
    path: '/people/[person]',
    items: [{ path: '/people/noor/' }],
  };
  assert.equal(entryShows(people, '/people/noor/'), true);
  assert.equal(entryShows(people, '/people/'), false);
  assert.equal(
    entryShows({ kind: 'item-template', path: '/__template/tpl-x/' }, '/__template/tpl-x/'),
    true,
  );
  assert.equal(entryShows({ kind: 'part', id: 'header', path: '---' }, '---'), false);
  assert.equal(entryShows(undefined, '/'), false);
});
