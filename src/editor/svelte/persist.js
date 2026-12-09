import { tick } from 'svelte';
import { editorHref } from '../lib/editor-url.js';
import { ui, previewClicks, pickElement, selectText } from './ui.svelte.js';
import { sourceIdOf } from '../../render/files.js';
import { isOpen, pushed } from './modals.svelte.js';
import { EDIT_PANELS, MOVED_OUT, PANELS, areaOf, panelOf, partOf, sectionKeyOf } from '../areas.js';

const KEY = 'editor:ui';
const KEPT = ['sources', 'media'];
const PAGE_TABS = ['sections', 'page-motion', 'style', 'page-settings'];
// a saved Element motion tab is Sections
// (never the id 'settings': that is the Site settings area, PANEL_ALIASES)
function pageTabOf(tab) {
  if (tab === 'element-motion') return 'sections';
  return tab;
}
// the part a stored or typed panel opens: an old "pages" panel with a Header view is now the
// Header area (?view=header, a saved session)
const partTarget = (id) =>
  partOf(id) && { kind: 'part', id, title: areaOf(id).label };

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
  if (q.has('view')) state.part = partTarget(q.get('view'));
  if (state.part && (!q.has('tab') || state.panel === 'pages')) state.panel = state.part.id;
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
  } else if (q.get('tab') === 'pages' || state.part || partOf(state.panel)) state.mode = 'edit';
  if (state.panel && !EDIT_PANELS.includes(state.panel)) state.mode = 'browse';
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
  if (['browse', 'edit'].includes(saved.mode) && EDIT_PANELS.includes(ui.panel)) ui.mode = saved.mode;
  if (partOf(ui.panel)) ui.target = saved.part?.id === ui.panel ? saved.part : partTarget(ui.panel);
  else if (saved.part && ui.mode === 'edit') ui.target = saved.part;
  ui.sections = Object.fromEntries(
    Object.entries(saved.sections || {}).map(([k, v]) => {
      const key = sectionKeyOf(k);
      return [key, key.startsWith('pagetab:') ? pageTabOf(v) : v];
    }),
  );
  if (typeof saved.library?.name === 'string') ui.library = { name: saved.library.name };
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
        themeElement: ui.themeElement,
        mode: ui.mode,
        media: ui.media,
        modals: ui.modals.filter((name) => KEPT.includes(name)),
        path: bridge.path(),
        page: ui.target?.pid,
        edit: ui.selection?.edit,
        panelY: document.querySelector('.ed-body')?.scrollTop || 0,
        previewY: bridge.api?.scrollTop() || 0,
      }),
    );
  });
}

export async function restorePlace() {
  if (!saved) return;
  const { sources, modals, item, path, page, edit, panelY, previewY } = saved;
  saved = null;

  if (sources && modals?.includes('sources')) {
    const list = live.current(sources.file)?.items;
    const at = Array.isArray(list) ? list.findIndex((it, i) => itemId(it, i) === item) : -1;
    ui.sources = { ...sources, index: at >= 0 ? at : sources.index, edit: null };
    ui.modals = ['sources', ...ui.modals.filter((name) => name !== 'sources')];
  }

  // the same page, though its slug (so its path) changed since: the session holds its id
  const samePage = path === bridge.path() || (!!page && live.routeOf(bridge.path())?.pid === page);
  if (!samePage) return;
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
  const { file, index } = ui.sources;
  const list = isOpen('sources') && file ? live.current(file)?.items : null;
  set('source', list && sourceIdOf(file));
  set('item', Array.isArray(list) && list[index] && itemId(list[index], index));
  set('property', Array.isArray(list) && list[index] && ui.sources.property);
  set('animation', ui.panel === 'animations' && ui.library.name);
  set('pages', ui.panel === 'pages' && ui.mode === 'browse' && '/');
  set('media', isOpen('media') && (ui.media.key || '/'));
  set('pick', isOpen('media') && ui.media.pick);
  const href = editorHref(url);
  if (href !== location.pathname + location.search + location.hash)
    history.replaceState(history.state, '', href);
}
