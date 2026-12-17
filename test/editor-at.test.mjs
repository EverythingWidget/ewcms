// The editor's address: `at` (the place) and `dialog` (what is open on top), src/editor/svelte/state/at.js.
// Areas and dialogs declare their own names (areas.js `at`, dialogs.svelte.js URL_DIALOGS), so
// the router has no case per area. Runs the real modules (the test preload compiles the runes).
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { AREAS, areaOf, opensIn } from '../src/editor/areas.js';
import { ui } from '../src/editor/svelte/state/ui.svelte.js';
import {
  URL_DIALOGS,
  argsOf,
  closeDialog,
  openDialog,
  openPageSettings,
  openSiteSettings,
} from '../src/editor/svelte/dialogs/dialogs.svelte.js';
import {
  applyPlace,
  dialogNow,
  formatAt,
  formatDialog,
  hostOf,
  openArea,
  openDialogAt,
  openDialogForm,
  parseAt,
  parseDialog,
  placeOf,
  writeAt,
} from '../src/editor/svelte/state/at.js';
import { resolveForm } from '../src/editor/forms/resolve.js';

const people = { items: [{ id: 'noor' }, { id: 'sam' }, { id: 'a b/c' }] };
const live = { current: (file) => (file === 'sources/people.json' ? people : null) };

beforeEach(() => {
  Object.assign(ui, {
    panel: 'areas',
    mode: 'browse',
    pageTab: null,
    themeElement: '',
    dialogs: [],
    sources: { file: '', index: 0, property: '', edit: null },
    media: { key: '', filter: 'all', pick: '', multi: null },
    target: { kind: 'page', pid: 'pag-aaaa', path: '/about/', title: 'About' },
  });
  ui.library = { name: '' };
  ui.sections = {};
});

const ROWS = [
  '',
  'pages',
  'page',
  'page/motion',
  'page/style',
  'header',
  'header/elements',
  'header/style',
  'footer',
  'theme/color',
  'theme/typography',
  'theme/layout',
  'templates',
  'animations',
  'animations/fade-up',
  'animations/a%20b%2Fc',
  'site-settings',
];

test('every row of the grammar: at in, the same at out', () => {
  for (const row of ROWS) assert.equal(formatAt(parseAt(row)), row, row);
  // the tab an area starts on is left out
  assert.equal(formatAt(parseAt('page/sections')), 'page');
  assert.equal(formatAt(parseAt('header/menu')), 'header');
  assert.deepEqual(parseAt('animations/a%20b%2Fc'), {
    panel: 'animations',
    edit: false,
    sub: 'a b/c',
  });
});

test('at=theme is the Areas list: Theme is a main menu heading, only its elements are places (#177)', () => {
  assert.equal(areaOf('theme').at.subOnly, true);
  assert.deepEqual(parseAt('theme'), parseAt(''));
  assert.deepEqual(parseAt('theme'), { panel: 'areas', edit: false, sub: '' });
  applyPlace(parseAt('theme'));
  assert.deepEqual([ui.panel, ui.mode, ui.themeElement], ['areas', 'browse', '']);
  // the Areas list opens no panel (App mounts one only for opensIn 'panel')
  assert.equal(opensIn(areaOf(ui.panel)), null);
  assert.equal(formatAt(parseAt('theme')), '');
});

test('a name that is no place is null, never a wrong screen', () => {
  for (const bad of [
    'pagess',
    'theme/nope',
    'pages/motion',
    'header/menu/x',
    'media/x',
    'about',
    'history',
    'page/%E0',
  ])
    assert.equal(parseAt(bad), null, bad);
});

test('every area that opens in the panel has an at, and each of its sub-places opens', () => {
  for (const area of AREAS) {
    if (opensIn(area) !== 'panel') {
      // Sources and Media are areas drawn as a dialog: their name is a place, still no panel
      if (area.at?.dialog) assert.equal(parseAt(area.at.name).panel, area.id, area.id);
      else assert.equal(area.at, undefined, `${area.id} opens a dialog or is not built: no place`);
      continue;
    }
    // a subOnly name alone is the Areas list (at=theme)
    assert.equal(parseAt(area.at.name).panel, area.at.subOnly ? 'areas' : area.id, area.id);
    for (const sub of area.at.subs ?? []) {
      const place = parseAt(`${area.at.edit ?? area.at.name}/${sub}`);
      assert.equal(place.panel, area.id, `${area.id}/${sub}`);
      assert.equal(place.sub, sub === area.at.start ? '' : sub, `${area.id}/${sub}`);
    }
  }
});

test('a new area works with no router change', () => {
  const areas = [
    ...AREAS,
    {
      id: 'reports',
      at: { name: 'reports', field: 'themeElement', subs: ['daily', 'weekly'] },
      opens: { panel() {} },
    },
  ];
  assert.deepEqual(parseAt('reports/weekly', areas), {
    panel: 'reports',
    edit: false,
    sub: 'weekly',
  });
  assert.equal(parseAt('reports/monthly', areas), null);
  applyPlace(parseAt('reports/weekly', areas), areas);
  assert.equal(ui.themeElement, 'weekly');
  assert.equal(formatAt(placeOf(ui, areas), areas), 'reports/weekly');
});

test('opening an at sets the panel, the mode and the sub-place; the ui gives the same at back', () => {
  const opened = (at) => {
    applyPlace(parseAt(at));
    return {
      panel: ui.panel,
      mode: ui.mode,
      pageTab: ui.pageTab,
      header: ui.sections.headertab,
      theme: ui.themeElement,
      lib: ui.library.name,
      target: ui.target.id,
    };
  };
  assert.deepEqual(opened('pages'), {
    panel: 'pages',
    mode: 'browse',
    pageTab: null,
    header: undefined,
    theme: '',
    lib: '',
    target: undefined,
  });
  assert.equal(opened('page/motion').pageTab, 'motion');
  assert.equal(opened('page/motion').mode, 'edit');
  assert.equal(opened('page').pageTab, 'sections');
  assert.deepEqual(
    [
      opened('header/style').panel,
      opened('header/style').mode,
      opened('header/style').header,
      opened('header/style').target,
    ],
    ['header', 'edit', 'style', 'header'],
  );
  assert.equal(opened('footer').target, 'footer');
  assert.equal(opened('theme/typography').theme, 'typography');
  assert.equal(opened('theme').panel, 'areas');
  assert.equal(opened('animations/fade-up').lib, 'fade-up');
  assert.equal(opened('templates').mode, 'browse');
  for (const row of ROWS) {
    applyPlace(parseAt(row));
    assert.equal(formatAt(placeOf()), row, row);
  }
});

test('the session never decides: a page tab only shows where the place is a page', () => {
  ui.pageTab = 'style';
  applyPlace(parseAt('templates'));
  assert.equal(formatAt(placeOf()), 'templates');
  ui.panel = 'pages';
  ui.mode = 'browse';
  assert.equal(formatAt(placeOf()), 'pages', 'the Pages list has no tab');
  ui.mode = 'edit';
  ui.pageTab = null;
  assert.equal(formatAt(placeOf()), 'page', 'a template or synced section has no tab');
});

test('dialogs: dialog in, the same dialog out; a Media key keeps its slashes, an item id any character', () => {
  const rows = [
    'sources',
    'sources/people',
    'sources/people/sam',
    'sources/people/sam/title',
    'media',
    'media/photos/a b.webp',
    'about',
    'page-settings',
  ];
  for (const row of rows) {
    const { entry, params } = parseDialog(row);
    assert.equal(formatDialog(entry, params), row, row);
  }
  const { entry, params } = parseDialog('sources/people/a%20b%2Fc/title');
  assert.deepEqual(params, ['people', 'a b/c', 'title']);
  assert.equal(formatDialog(entry, params), 'sources/people/a%20b%2Fc/title');
  assert.deepEqual(parseDialog('media/photos/a b.webp').params, ['photos/a b.webp']);
  assert.equal(parseDialog('publish'), null);
  assert.equal(parseDialog('nope'), null);
});

test('only dialogs that show something have a URL', () => {
  assert.deepEqual(
    URL_DIALOGS.map((d) => d.dialog),
    [
      'sources',
      'media',
      'addPage',
      'publish',
      'about',
      'pageSettings',
      'siteSettings',
      'widgets',
      'previewDialog',
    ],
  );
  for (const name of ['makeSynced', 'unsavedEdits', 'saveFailed', 'firstRun', 'itemDialog']) {
    ui.dialogs = [];
    openDialog(name);
    assert.equal(dialogNow(live), '', name);
  }
  // an action over a window leaves the window in the URL
  ui.dialogs = ['widgets'];
  openDialog('makeSynced');
  assert.equal(dialogNow(live), 'widgets');
});

test('each URL dialog opens from its address, and closing it leaves at and drops dialog', () => {
  const q = () => {
    const p = new URLSearchParams();
    writeAt(p, live);
    return Object.fromEntries(p);
  };
  applyPlace(parseAt('pages'));

  assert.equal(openDialogAt('sources/people/sam/title', live), 'opened');
  assert.deepEqual(ui.dialogs, ['sources']);
  assert.deepEqual(
    { ...ui.sources },
    { file: 'sources/people.json', index: 1, property: 'title', edit: null, tab: 'items' },
  );
  // Sources is an area: its item is the form, at the Sources area (#174)
  assert.deepEqual(q(), { at: 'sources', form: 'source/people/items/sam/title' });
  closeDialog();
  assert.deepEqual(q(), { at: 'pages' });

  assert.equal(openDialogAt('sources/people/a%20b%2Fc', live), 'opened');
  assert.equal(ui.sources.index, 2);
  assert.deepEqual(q(), { at: 'sources', form: 'source/people/items/a%20b%2Fc' });
  closeDialog();

  assert.equal(openDialogAt('media/photos/a.webp', live), 'opened');
  assert.equal(ui.media.key, 'photos/a.webp');
  assert.deepEqual(q(), { at: 'media', form: 'media/photos/a.webp' });
  closeDialog();

  // About is a named form (#175 Part 2): an old dialog=about link is written as form=about
  assert.equal(openDialogAt('about', live), 'opened');
  assert.deepEqual(q(), { at: 'pages', form: 'about' });
  closeDialog();
  assert.deepEqual(q(), { at: 'pages' });

  // a dialog over the Areas list: no at, only the dialog
  applyPlace(parseAt(''));
  openDialogAt('about', live);
  assert.deepEqual(q(), { form: 'about' });
});

test('Site settings is a dialog over the place: form=site-settings/<tab>, the default tab too; old at=site-settings links open it on Name & Details (#175 Part 4a)', () => {
  const q = () => {
    const p = new URLSearchParams();
    writeAt(p, live);
    return Object.fromEntries(p);
  };
  ui.dialogs = [];
  applyPlace(parseAt('pages'));
  const seo = resolveForm('site-settings/seo');
  assert.equal(seo.surface, 'dialog');
  assert.deepEqual(
    seo.tabs.map((t) => t.id),
    ['general', 'seo', 'forms', 'redirects', 'images', 'cookies', 'custom-code'],
  );
  assert.equal(seo.tab, 'seo');
  assert.equal(hostOf(seo), null, 'no screen of its own');
  assert.equal(openDialogForm(seo, live), true);
  assert.deepEqual(ui.dialogs, ['siteSettings']);
  // it opens over the place: at stays the place under it, and it is never a dialog=
  assert.deepEqual(q(), { at: 'pages', form: 'site-settings/seo' });
  openSiteSettings('custom-code');
  assert.deepEqual(q(), { at: 'pages', form: 'site-settings/custom-code' });
  closeDialog();
  assert.deepEqual(q(), { at: 'pages' });

  // from the Areas list, on its default tab, told too
  applyPlace(parseAt(''));
  openSiteSettings();
  assert.deepEqual(q(), { form: 'site-settings/general' });
  closeDialog();

  // an old at=site-settings link: the Areas list, Site settings open over it
  const old = parseAt('site-settings');
  applyPlace(parseAt(''));
  assert.equal(openArea(old, null, live), true);
  assert.deepEqual(ui.dialogs, ['siteSettings']);
  assert.deepEqual(q(), { form: 'site-settings/general' });
  closeDialog();
});

test('Page settings is a form: form=pag-<id> for any page, form=tpl-<id> for a template; old dialog=page-settings is the page in the path (#174)', () => {
  const q = () => {
    const p = new URLSearchParams();
    writeAt(p, live);
    return Object.fromEntries(p);
  };
  applyPlace(parseAt('page'));
  assert.equal(openDialogAt('page-settings', live), 'opened');
  assert.deepEqual(ui.dialogs, ['pageSettings']);
  assert.deepEqual({ ...argsOf('pageSettings') }, { file: 'pages/pag-aaaa.json', title: 'About' });
  assert.equal(dialogNow(live), '', 'never written as a dialog');
  assert.deepEqual(q(), { at: 'page', form: 'pag-aaaa' });
  closeDialog();
  assert.deepEqual(q(), { at: 'page' });

  openPageSettings({ file: 'pages/pag-bbbb.json', title: 'Other' });
  assert.deepEqual(q(), { at: 'page', form: 'pag-bbbb' });
  closeDialog();
  assert.equal(
    openDialogForm({ surface: 'dialog', target: { kind: 'page-settings', id: 'pag-bbbb' } }, live),
    true,
  );
  assert.equal(argsOf('pageSettings').file, 'pages/pag-bbbb.json');
  closeDialog();

  ui.target = { kind: 'item-template', id: 'tpl-abcd', path: '/__template/tpl-abcd/', title: 'T' };
  assert.equal(openDialogAt('page-settings', live), 'opened');
  assert.equal(argsOf('pageSettings').file, 'templates/tpl-abcd.json');
  assert.equal(q().form, 'tpl-abcd');
  closeDialog();
  assert.equal(
    openDialogForm({ surface: 'popup', target: { kind: 'widget', id: 'wdg-a' } }, live),
    false,
  );

  ui.target = { kind: 'part', id: 'header', title: 'Header' };
  assert.equal(openDialogAt('page-settings', live), 'unavailable');
  assert.deepEqual(ui.dialogs, []);
});

test('a picker that needs the code that opened it is named in the URL but not reopened from it', () => {
  openDialog('widgets', { at: 0, types: [], onpick() {} });
  assert.equal(dialogNow(live), 'widgets');
  closeDialog();
  assert.equal(openDialogAt('widgets', live), 'skipped');
  assert.equal(openDialogAt('preview', live), 'skipped');
  assert.deepEqual(ui.dialogs, []);
  assert.equal(openDialogAt('nope', live), 'unknown');
});

test('an inline form names the area that draws it; a popup or a dialog names none (#174)', () => {
  const at = (form) => {
    const host = hostOf(form);
    return host && formatAt(host);
  };
  assert.equal(
    at({ surface: undefined, target: { kind: 'named', name: 'typography' } }),
    'theme/typography',
  );
  assert.equal(
    at({ surface: 'inline', tab: 'elements', target: { kind: 'named', name: 'header' } }),
    'header/elements',
  );
  assert.equal(
    at({ surface: 'inline', tab: 'menu', target: { kind: 'named', name: 'header' } }),
    'header',
  );
  assert.equal(
    at({ surface: 'inline', target: { kind: 'page-style', id: 'pag-x' } }),
    'page/style',
  );
  assert.equal(
    at({ surface: 'inline', target: { kind: 'page-motion', id: 'pag-x' } }),
    'page/motion',
  );
  assert.equal(at({ target: { kind: 'named', name: 'animations' } }), 'animations');
  assert.equal(
    at({ surface: 'popup', tab: 'layout', target: { kind: 'widget', id: 'wdg-a' } }),
    null,
  );
  assert.equal(at({ surface: 'dialog', target: { kind: 'page-settings', id: 'pag-x' } }), null);
  assert.equal(at(null), null);
});

test('Theme, Header and Page style/motion are written as at and form; a popup form over them keeps the sub-place in at (#174)', () => {
  const q = () => {
    const p = new URLSearchParams();
    writeAt(p, live);
    return Object.fromEntries(p);
  };
  applyPlace(parseAt('theme/color'));
  assert.deepEqual(q(), { at: 'theme', form: 'color' });
  // old at=theme/<name> links still open the named form under at=theme (#175 Part 4b)
  for (const name of ['typography', 'layout']) {
    applyPlace(parseAt('theme/' + name));
    assert.equal(ui.themeElement, name);
    assert.deepEqual(q(), { at: 'theme', form: name });
  }
  applyPlace(parseAt('header'));
  assert.deepEqual(q(), { at: 'header', form: 'header/menu' });
  applyPlace(parseAt('header/style'));
  assert.deepEqual(q(), { at: 'header', form: 'header/style' });
  // a part (the Header) is the target there; a page is again once the preview shows one
  ui.target = { kind: 'page', pid: 'pag-aaaa', path: '/about/', title: 'About' };
  applyPlace(parseAt('page/style'));
  assert.deepEqual(q(), { at: 'page', form: 'pag-aaaa/style' });
  applyPlace(parseAt('page/motion'));
  assert.deepEqual(q(), { at: 'page', form: 'pag-aaaa/motion' });
  applyPlace(parseAt('page'));
  assert.deepEqual(q(), { at: 'page' });
  applyPlace(parseAt('header/elements'));
  ui.form = 'wdg-ab7l/content';
  assert.deepEqual(q(), { at: 'header/elements', form: 'wdg-ab7l/content' });
  ui.form = '';
});

test('a library animation is an inline form under at=animations; old at=animations/<name> links still open it (#175 Part 4d)', () => {
  const q = () => {
    const p = new URLSearchParams();
    writeAt(p, live);
    return Object.fromEntries(p);
  };
  applyPlace(parseAt('animations/fade-up'));
  assert.equal(ui.library.name, 'fade-up');
  assert.deepEqual(q(), { at: 'animations', form: 'animation/fade-up' });
  // a loaded form=animation/<name> opens Animations on that animation, written back the same
  applyPlace(parseAt(''));
  applyPlace(hostOf(resolveForm('animation/a%20b%2Fc')));
  assert.equal(ui.panel, 'animations');
  assert.equal(ui.library.name, 'a b/c');
  assert.deepEqual(q(), { at: 'animations', form: 'animation/a%20b%2Fc' });
  // the list of animations is no form
  applyPlace(parseAt('animations'));
  assert.deepEqual(q(), { at: 'animations' });
});

test('writeAt writes the open form next to the place; a closed form leaves no form param (#174)', () => {
  applyPlace({ panel: 'pages', edit: false, sub: '' });
  ui.form = 'wdg-ab7l/layout';
  const q = new URLSearchParams('edit&form=old');
  writeAt(q, live);
  assert.deepEqual([q.get('at'), q.get('form')], ['pages', 'wdg-ab7l/layout']);
  ui.form = '';
  writeAt(q, live);
  assert.equal(q.has('form'), false);
});

test('Sources and Media are areas: their place and form come from the dialog; a source list alone is at=sources/<src> (#174)', () => {
  const q = () => {
    const p = new URLSearchParams();
    writeAt(p, live);
    return Object.fromEntries(p);
  };
  applyPlace(parseAt('pages'));
  ui.form = 'wdg-ab7l/content';
  openDialog('sources', { file: 'sources/empty.json', index: 0, property: '', edit: null });
  assert.deepEqual(q(), { at: 'sources/empty' }, 'a list with no item open has no form');
  assert.deepEqual(parseAt('sources/empty'), { panel: 'sources', edit: false, sub: 'empty' });
  closeDialog();
  assert.deepEqual(q(), { at: 'pages', form: 'wdg-ab7l/content' }, 'the place and form under it');

  // a dialog over an area stays the dialog, the area stays at and form
  openDialog('media', { ...ui.media, key: 'a.webp' });
  openDialog('widgets');
  assert.deepEqual(q(), { at: 'media', form: 'media/a.webp', dialog: 'widgets' });
});

test('the Media picker is transient: out of the URL, the at and form under it untouched (#174)', () => {
  const q = () => {
    const p = new URLSearchParams();
    writeAt(p, live);
    return Object.fromEntries(p);
  };
  applyPlace(parseAt('page'));
  ui.form = 'wdg-ab7l/content';
  openDialog('media', { ...ui.media, key: 'a.webp', pick: 'pages/pag-aaaa.json#/image' });
  assert.deepEqual(q(), { at: 'page', form: 'wdg-ab7l/content' });
  closeDialog();

  // picking images for a source's list, over Sources: Sources stays the place
  openDialog('sources', { file: 'sources/people.json', index: 1, property: '', edit: null });
  openDialog('media', {
    ...ui.media,
    key: '',
    pick: '',
    multi: { list: 'sources/people.json#/items' },
  });
  assert.deepEqual(q(), { at: 'sources', form: 'source/people/items/sam' });
});

test('#175 Part 4c: the Properties tab of Sources is at=sources&form=source/<source>/properties, and that link opens it', () => {
  const q = () => {
    const p = new URLSearchParams();
    writeAt(p, live);
    return Object.fromEntries(p);
  };
  applyPlace(parseAt('pages'));
  const form = resolveForm('source/people/properties', {
    content: { 'sources/people.json': people },
  });
  const host = hostOf(form);
  assert.deepEqual(host, { panel: 'sources', edit: false, sub: '' });
  assert.equal(openArea(host, form, live), true);
  assert.deepEqual(ui.dialogs, ['sources']);
  assert.equal(ui.sources.file, 'sources/people.json');
  assert.equal(ui.sources.tab, 'properties');
  assert.deepEqual(q(), { at: 'sources', form: 'source/people/properties' });
  // back on Items, the item is the form again
  ui.sources.tab = 'items';
  assert.deepEqual(q(), { at: 'sources', form: 'source/people/items/noor' });
  closeDialog();
});
