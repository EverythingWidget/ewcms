import { tick } from 'svelte';
import { editorHref } from '../lib/editor-url.js';
import { ui, previewClicks, pickElement, selectText } from './ui.svelte.js';
import { sourceIdOf } from '../../render/files.js';
import { isOpen, pushed } from './modals.svelte.js';
import { MOVED_OUT, PANELS, panelOf, sectionKeyOf } from '../areas.js';

const KEY = 'editor:ui';
const KEPT = ['sources', 'media'];
const PAGE_TABS = ['sections', 'page-motion', 'style', 'page-settings'];
// a saved Element motion tab is Sections
// (never the id 'settings': that is the Site settings area, PANEL_ALIASES)
function pageTabOf(tab) {
  if (tab === 'element-motion') return 'sections';
  return tab;
}
const VIEWS = { header: 'Header', footer: 'Footer' };

let bridge, live;
let saved = null;

function readSession() {
  try {
    return JSON.parse(sessionStorage.getItem(KEY)) || {};
  } catch {
    return {};
  }
}

function readState() {
  const state = readSession();
  const q = new URLSearchParams(location.search);
  state.panel = panelOf(state.panel);
  const tab = panelOf(q.get('tab'));
  if (q.has('tab')) state.panel = PANELS.includes(tab) ? tab : 'areas';
  if (q.has('view')) {
    state.part = VIEWS[q.get('view')] && {
      kind: 'part',
      id: q.get('view'),
      title: VIEWS[q.get('view')],
    };
    if (state.part && !q.has('tab')) state.panel = 'pages';
  }
  if (q.has('source')) {
    state.sources = {
      file: `sources/${q.get('source')}.json`,
      index: 0,
      property: q.get('property') || '',
    };
    state.item = q.get('item');
    state.modals = pushed(state.modals || [], 'sources');
  }
  if (q.has('media')) {
    state.media = {
      key: q.get('media') === '/' ? '' : q.get('media'),
      filter: state.media?.filter || 'all',
      pick: q.get('pick') || '',
      multi: null,
    };
    state.modals = pushed(state.modals || [], 'media');
  }
  if (q.has('pages')) {
    if (!q.has('tab')) state.panel = 'pages';
    state.mode = 'browse';
    state.pagesWin = { folder: q.get('pages').replace(/^\/+|\/+$/g, '') };
  } else if (q.get('tab') === 'pages' || state.part) state.mode = 'edit';
  if (state.panel && state.panel !== 'pages') state.mode = 'browse';
  if (q.has('animation')) {
    const moved = MOVED_OUT[q.get('tab')]?.animation;
    if (!q.has('tab') || moved) state.panel = moved || 'animations';
    state.library = { name: q.get('animation') };
  } else if (q.get('tab') === 'animations') state.library = { name: '' };
  return state;
}

export function restoreUi(preview, content) {
  bridge = preview;
  live = content;
  saved = readState();
  if (PANELS.includes(saved.panel)) ui.panel = saved.panel;
  if (PAGE_TABS.includes(pageTabOf(saved.pageTab))) ui.pageTab = pageTabOf(saved.pageTab);
  if (['browse', 'edit'].includes(saved.mode) && ui.panel === 'pages') ui.mode = saved.mode;
  if (saved.part && ui.mode === 'edit') ui.target = saved.part;
  ui.sections = Object.fromEntries(
    Object.entries(saved.sections || {}).map(([k, v]) => {
      const key = sectionKeyOf(k);
      return [key, key.startsWith('pagetab:') ? pageTabOf(v) : v];
    }),
  );
  if (typeof saved.library?.name === 'string') ui.library = { name: saved.library.name };
  if (typeof saved.pagesWin?.folder === 'string') ui.pagesWin = { folder: saved.pagesWin.folder };
  if ('themeElement' in saved)
    ui.themeElement = ['color', 'typography', 'layout'].includes(saved.themeElement) ? saved.themeElement : '';
  if (saved.media) {
    ui.media = { ...ui.media, ...saved.media };
    delete ui.media.open;
  }
  if (saved.modals?.includes('media')) ui.modals = ['media'];

  addEventListener('pagehide', () => {
    sessionStorage.setItem(
      KEY,
      JSON.stringify({
        panel: ui.panel,
        pageTab: ui.pageTab,
        part: ui.target?.kind === 'part' ? ui.target : null,
        sections: ui.sections,
        sources: ui.sources,
        library: ui.library,
        pagesWin: ui.pagesWin,
        themeElement: ui.themeElement,
        mode: ui.mode,
        media: ui.media,
        modals: ui.modals.filter((name) => KEPT.includes(name)),
        path: bridge.path(),
        edit: ui.selection?.edit,
        panelY: document.querySelector('.ed-body')?.scrollTop || 0,
        previewY: bridge.api?.scrollTop() || 0,
      }),
    );
  });
}

export async function restorePlace() {
  if (!saved) return;
  const { sources, modals, item, path, edit, panelY, previewY } = saved;
  saved = null;

  if (sources && modals?.includes('sources')) {
    const list = live.current(sources.file)?.items;
    const at = Array.isArray(list) ? list.findIndex((it, i) => itemId(it, i) === item) : -1;
    ui.sources = { ...sources, index: at >= 0 ? at : sources.index, edit: null };
    ui.modals = ['sources', ...ui.modals.filter((name) => name !== 'sources')];
  }

  if (path !== bridge.path()) return;
  bridge.api.scrollTop(previewY);
  const el = edit && bridge.doc.querySelector(`[data-edit="${CSS.escape(edit)}"]`);
  if (el && previewClicks() !== 'visitor') pickElement(el, 'text', { quiet: true });
  if (el) selectText(edit, { quiet: true });
  await tick();
  requestAnimationFrame(() => {
    const panel = document.querySelector('.ed-body');
    if (panel) panel.scrollTop = panelY;
  });
}

const itemId = (it, index) => it?.slug || String(index + 1);

export function writeUrl() {
  const url = new URL(location.href);
  const q = url.searchParams;
  const set = (key, value) => (value ? q.set(key, value) : q.delete(key));
  set('tab', ui.panel);
  set('view', ui.target?.kind === 'part' && ui.target.id);
  const { file, index } = ui.sources;
  const list = isOpen('sources') && file ? live.current(file)?.items : null;
  set('source', list && sourceIdOf(file));
  set('item', Array.isArray(list) && list[index] && itemId(list[index], index));
  set('property', Array.isArray(list) && list[index] && ui.sources.property);
  set('animation', ui.panel === 'animations' && ui.library.name);
  set(
    'pages',
    ui.panel === 'pages' && ui.mode === 'browse' && `/${ui.pagesWin.folder}/`.replace('//', '/'),
  );
  set('media', isOpen('media') && (ui.media.key || '/'));
  set('pick', isOpen('media') && ui.media.pick);
  const href = editorHref(url);
  if (href !== location.pathname + location.search + location.hash)
    history.replaceState(history.state, '', href);
}
