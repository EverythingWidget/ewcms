// What a reload keeps. The URL says where the editor is (the place `at`, the open `form` and
// the dialog on top, at.js); the session (sessionStorage) keeps only small in-place state: scroll positions, the
// selected text, the open accordion sections and the Media filter.
import { tick } from 'svelte';
import { editorHref } from '../../lib/editor-url.js';
import { ui, FORM_TAB_KEY, previewClicks, pickElement, selectText } from './ui.svelte.js';
import { pageFileOf, SITE } from '../../../render/files.js';
import { resolveFormFallback } from '../../forms/resolve.js';
import { toast } from './toasts.svelte.js';
import {
  applyPlace,
  dialogOfPlace,
  hostOf,
  openArea,
  openDialogForm,
  openPopupForm,
  openDialogAt,
  parseAt,
  writeAt,
} from './at.js';

const KEY = 'editor:ui';

let bridge, live;
let saved = null;
let wanted = null;

function readSession() {
  try {
    return JSON.parse(sessionStorage.getItem(KEY)) || {};
  } catch {
    return {};
  }
}

// the tab of the page and of the Header are place, not accordion state: the URL holds them
const accordions = (sections = {}) =>
  Object.fromEntries(
    Object.entries(sections).filter(([k]) => k !== 'headertab' && !k.startsWith('pagetab:')),
  );

export function restoreUi(preview, content) {
  bridge = preview;
  live = content;
  saved = readSession();
  const q = new URLSearchParams(location.search);
  let place = parseAt(q.get('at'));
  if (!place) {
    toast(`There is no place “${q.get('at')}” in the editor`, { kind: 'error' });
    console.warn(`[ewcms] at=${q.get('at')} is not found; opened the main sidebar menu`);
    place = parseAt('');
  }
  ui.sections = accordions(saved.sections);
  // the open form: an explicit form path in the address wins over the session's (#89)
  const form = q.get('form');
  try {
    ui.form = form || sessionStorage.getItem(FORM_TAB_KEY) || '';
  } catch {
    // no session storage: only an explicit form path can open a form
    ui.form = form || '';
  }
  if (saved.media?.filter) ui.media = { ...ui.media, filter: saved.media.filter };
  // Sources and Media are areas drawn as a dialog: it opens once the content is there, over the Areas list
  const area = dialogOfPlace(place) ? place : null;
  applyPlace(area ? parseAt('') : place);
  wanted = {
    form,
    at: place.panel === 'areas' ? '' : q.get('at'),
    area,
    dialog: q.get('dialog'),
    tab: place.edit && place.panel === 'pages' ? place.sub : '',
  };

  addEventListener('pagehide', () => {
    sessionStorage.setItem(
      KEY,
      JSON.stringify({
        sections: accordions(ui.sections),
        media: { filter: ui.media.filter },
        path: bridge.path(),
        page: ui.target?.pid,
        edit: ui.selection?.edit,
        panelY: document.querySelector('.app__body')?.scrollTop || 0,
        previewY: bridge.api?.scrollTop() || 0,
      }),
    );
  });
}

// once the page is showing: what needs it (the page's own tab, a dialog over it), then the scroll
export async function restorePlace() {
  if (!saved) return;
  const { path, page, edit, panelY, previewY } = saved;
  const { form, area, dialog, at } = wanted;
  let { tab } = wanted;
  saved = wanted = null;

  // a loaded form wins over `at`: an inline one moves `at` to the area that draws it; its ids
  // are looked up in the language of the page path, never a lang param (#174)
  // a stale path falls back to its nearest live step: field -> tab -> form -> at (#176)
  const found =
    form &&
    resolveFormFallback(form, {
      content: live.files,
      path: location.pathname,
      languages: live.files?.[SITE]?.languages || [],
    });
  const resolved = found ? found.resolved : null;
  if (form && found?.form !== form) {
    const to = found ? `form=${found.form}` : at ? `at=${at}` : 'the main sidebar menu';
    toast(`There is no “${form}” here; opened ${to.replace(/^form=|^at=/, '')} instead`, {
      kind: 'error',
    });
    console.warn(`[ewcms] form=${form} is not found; opened ${to}`);
    ui.form = found ? found.form : '';
  }
  const host = hostOf(resolved);
  // a Sources item or Media image form opens its area's dialog on it; the dialog's state holds it, not ui.form;
  // so does a panel's (Theme, Header, Page style) its place, and Page settings its dialog; a widget's or
  // a section's form opens its popup, and ui.form keeps its path and tab
  if (host && openArea(host, resolved, live)) ui.form = '';
  else if (host) {
    applyPlace(host);
    ui.form = '';
    tab = host.edit && host.panel === 'pages' ? host.sub : '';
  } else if (openDialogForm(resolved, live)) ui.form = '';
  else if (!openPopupForm(resolved) && area) openArea(area, null, live);

  const pid = live.routeOf(bridge.path())?.pid;
  if (tab && pid) ui.sections[`pagetab:${pageFileOf(pid)}`] = tab;
  if (dialog) {
    const result = openDialogAt(dialog, live);
    if (result === 'unknown' || result === 'unavailable')
      toast(`The address names a dialog (${dialog}) that can't open here`, { kind: 'error' });
  }

  // the same page, though its slug (so its path) changed since: the session holds its id
  const samePage = path === bridge.path() || (!!page && pid === page);
  if (!samePage) return;
  bridge.api.scrollTop(previewY);
  const el = edit && bridge.doc.querySelector(`[data-edit="${CSS.escape(edit)}"]`);
  if (el && previewClicks() !== 'visitor') pickElement(el, 'text', { quiet: true });
  if (el) selectText(edit, { quiet: true });
  await tick();
  requestAnimationFrame(() => {
    const panel = document.querySelector('.app__body');
    if (panel) panel.scrollTop = panelY;
  });
}

export function writeUrl() {
  const url = new URL(location.href);
  writeAt(url.searchParams, live);
  const href = editorHref(url);
  if (href !== location.pathname + location.search + location.hash)
    history.replaceState(history.state, '', href);
}
