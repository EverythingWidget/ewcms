// Browse and edit (ui.mode): the one source of what a preview click does (previewClicks), Edit
// / Done in the header (Done saves first), the footer's Desktop | Phone and undo / redo (edit
// only), and the pages list's active row (the page in the preview).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadUi } from '../scripts/load-ui.mjs';
import { entryShows } from '../src/editor/lib/pages.js';

const src = (f) => readFileSync(new URL(`../src/editor/${f}`, import.meta.url), 'utf8');

test('previewClicks comes from ui.mode only: browse is visitor, edit arranges', async () => {
  const { ui, previewClicks } = await loadUi();
  assert.equal(ui.mode, 'browse', 'the editor opens in browse');
  for (const panel of ['areas', 'pages', 'theme', 'templates', 'animations', 'site-settings']) {
    ui.panel = panel;
    for (const tab of [null, 'sections', 'element-motion']) {
      ui.pageTab = tab;
      ui.mode = 'browse';
      assert.equal(previewClicks(), 'visitor', `${panel} ${tab}`);
      ui.mode = 'edit';
      // (the old Element motion tab is in Sections: its tree opens the elements, no animate)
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
  setMode('edit'); // no change: no call
  setMode('arrange'); // not a mode
  setMode('browse');
  assert.deepEqual(calls, [
    ['visitor', 'edit'],
    ['arrange', 'browse'],
  ]);
  assert.equal(ui.mode, 'browse');
});

test('main.js: another panel than Pages browses; back in browse nothing stays selected', () => {
  const main = src('main.js');
  assert.match(main, /else if \(panel !== EDIT_PANEL && ui\.mode !== 'browse'\) setMode\('browse'\);/);
  assert.match(main, /hooks\.clicks = modeChanged;/);
  assert.match(
    main,
    /function toBrowse\(\) \{\s*ui\.originStack = \[\];\s*closePopup\(\);\s*deselect\(\);\s*lockPart\(\);/,
  );
  // an item template opened from a List: edit
  assert.match(main, /setPanel\(EDIT_PANEL\);\s*setMode\('edit'\);\s*pickTarget\(entry\);/);
  // the old flag is gone everywhere
  for (const f of [
    'svelte/ContentPanel.svelte',
    'svelte/PagesList.svelte',
    'svelte/PageHead.svelte',
  ])
    assert.doesNotMatch(src(f), /pagesWin\.open|open: (true|false), folder/, f);
});

test('header: status | Edit / Done (one 80px slot) | Publish; Done saves, then browses', () => {
  const app = src('svelte/App.svelte');
  const head = app.slice(app.indexOf('<header class="app__head">'), app.indexOf('</header>'));
  assert.match(head, /class="app__actions"/);
  assert.match(head, /class="app__pending"/);
  assert.match(head, /data-edit-toggle/);
  assert.match(head, /\{editing \? 'Done' : 'Edit'\}/);
  assert.match(head, /variant="primary"/);
  // Publish: only when something is new (unsaved, saved not published, commits not pushed)
  assert.match(
    head,
    /disabled=\{ui\.publishing \|\| \(!unpublished\.length && !ahead && !live\.changes\)\}/,
  );
  assert.ok(head.indexOf('data-edit-toggle') < head.indexOf('variant="primary"'));
  assert.match(app, /\[data-edit-toggle\]\) \{\s*min-width: 80px;/);
  // Done: saved, then browse (an item template: back to Templates, setPanel browses)
  assert.match(
    app,
    /async function done\(\) \{\s*if \(!\(await actions\.save\(\)\)\) return;[\s\S]*?if \(ui\.target\?\.kind === 'item-template'\) actions\.setPanel\(TEMPLATES_PANEL\);\s*else if \(partOf\(ui\.panel\)\) actions\.setPanel\('areas'\);\s*else setMode\('browse'\);/,
  );
  assert.match(
    app,
    /function edit\(\) \{\s*if \(ui\.panel !== EDIT_PANEL\) actions\.setPanel\(EDIT_PANEL\);\s*setMode\('edit'\);/,
  );
  // Ctrl+S saves
  assert.match(src('keys.js'), /mod && k === 's'\) \{\s*e\.preventDefault\(\);\s*save\(\);/);
});

test('footer: the Desktop / Phone tip, Desktop | Phone (32px icon cells); undo / redo only in edit, last', () => {
  const app = src('svelte/App.svelte');
  const foot = app.slice(app.indexOf('<footer class="app__foot">'), app.indexOf('</footer>'));
  assert.match(app, /\['desktop', 'Desktop', 'desktop'\]/);
  assert.match(app, /\['phone', 'Phone', 'mobile-screen-button'\]/);
  // the one SegmentedControl, icon cells (its 32×32 look is its own: SegmentedControl.svelte)
  assert.match(foot, /<SegmentedControl\s+variant="icon"\s+label="Preview size"/);
  assert.match(foot, /value=\{ui\.viewport\}/);
  const order = [
    'label="About Desktop and Phone"',
    'label="Preview size"',
    'app__foot-gap',
    '{#if editing}',
    'icon="rotate-left"',
    'icon="rotate-right"',
  ];
  const at = order.map((s) => foot.indexOf(s));
  assert.ok(
    at.every((n, i) => n > 0 && (i === 0 || n > at[i - 1])),
    at.join(' '),
  );
  assert.match(
    src('svelte/SegmentedControl.svelte'),
    /\.segmented-control--icon \.segmented-control__btn\)? \{[^}]*width: var\(--size-control\);[^}]*height: var\(--size-control\);/,
  );
  // Sources and Media open from the areas' list only (AreaList.svelte), not from here
  assert.doesNotMatch(foot, /label="Sources"|label="Media"|openSources|openMedia/);
  // no update pill: the update is in About (an area, AboutModal.svelte); the gap stays empty
  assert.match(foot, /<span class="app__foot-gap"><\/span>/);
});

test('pages list: no edit pens (their 24px slot kept), the page in the preview is the active row (A2)', () => {
  const list = src('svelte/PagesList.svelte');
  assert.doesNotMatch(list, /pen-to-square/);
  assert.match(list, /active=\{isActive\(r\)\}/);
  assert.match(list, /sel=\{sel === r\.id\}/);
  assert.match(
    src('svelte/PageRow.svelte'),
    /&\.is-active \{\s*background: color-mix\(\s*in srgb,\s*var\(--c-page-accent\) 9%,\s*color-mix\(in srgb, var\(--c-text\) 14%, var\(--c-page-card\)\)\s*\);/,
  );
  // browse: a click only selects and shows; Header or Footer open for editing (F114)
  // (edit is in Pages: a template opened from Templates moves there first)
  assert.match(
    list,
    /function open\(row\) \{\s*show\(row\);\s*if \(ui\.panel !== 'pages'\) actions\.setPanel\('pages'\);\s*setMode\('edit'\);/,
  );
  // (a Header or Footer row opens it: pages-list-head.test.mjs)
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

test('persist: the URL keeps browse (&pages=) or edit (tab=pages without it); other tabs browse', () => {
  const p = src('svelte/persist.js');
  assert.match(p, /if \(q\.has\('pages'\)\) \{\s*if \(!q\.has\('tab'\)\) state\.panel = 'pages';\s*state\.mode = 'browse';/);
  assert.match(p, /else if \(q\.get\('tab'\) === 'pages' \|\| state\.part \|\| partOf\(state\.panel\)\) state\.mode = 'edit';/);
  assert.match(p, /if \(state\.panel && !EDIT_PANELS\.includes\(state\.panel\)\) state\.mode = 'browse';/);
  assert.match(p, /ui\.panel === 'pages' &&\s*ui\.mode === 'browse' &&/);
  assert.match(p, /mode: ui\.mode,/);
});
