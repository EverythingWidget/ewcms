import { popupStays } from '../../overlay/multi-select.js';
import { flushPendingCommits } from '../../lib/commit-delay.js';
export const ui = $state({
  loadError: '',
  mode: 'browse',
  panel: 'areas',
  pageTab: null,
  viewport: 'desktop',
  saving: false,
  saved: false,
  publishing: false,
  pub: null,
  status: '',
  pages: [],
  // the other languages' paths (/en/over-ons/), from the editor's load: redirects may go there
  otherPaths: [],
  lang: '',
  previewAt: {},
  focusParam: null,
  specimenFrom: '',
  path: '/',
  originStack: [],
  target: { kind: 'page', path: '/', title: 'Home' },
  previewVersion: 0,
  selection: null,
  peek: null,
  secRows: null,
  anim: null,
  widget: null,
  popup: false,
  customCode: null,
  popupShut: false,
  hot: null,
  multi: [],
  anchor: null,
  mod: false,
  selSection: null,
  selSections: [],
  section: null,
  rich: null,
  link: null,
  picked: null,
  hoverEl: null,
  sections: {},
  dialogs: [],
  sources: { file: '', index: 0, property: '', edit: null },
  media: { key: '', filter: 'all', pick: '', multi: null },
  library: { name: '' },
  themeElement: '',
  colorFormat: 'hex',
  form: '',
  // the open Menu item popup: its place in header.json's menu, '1' or '1.0' (a
  // dropdown's link); null when closed. Its form (form=mn-…) is told in the URL from ui.form
  menuItem: null,
});

export function previewClicks() {
  return ui.mode === 'edit' ? 'arrange' : 'visitor';
}

export function setMode(mode) {
  if (mode !== 'browse' && mode !== 'edit') return;
  if (ui.mode === mode) return;
  const before = previewClicks();
  ui.mode = mode;
  hooks.clicks(before);
}

export function selectWidgets(ids) {
  const list = ids.filter((id, i) => id && ids.indexOf(id) === i);
  const one = list.length === 1 ? list[0] : null;
  if (ui.widget !== one) ui.selection = null;
  if (!popupStays(list.length)) ui.popup = false;
  ui.multi = list.length > 1 ? list : [];
  ui.widget = one;
  ui.section = null;
  ui.selSection = null;
  ui.selSections = [];
}

export function selectSection(id) {
  ui.popup = false;
  ui.selection = null;
  ui.multi = [];
  ui.widget = null;
  ui.section = null;
  ui.selSection = id;
  ui.selSections = [];
}

export function selectSections(ids, last = ids.at(-1) ?? null) {
  const list = ids.filter((id, i) => id && ids.indexOf(id) === i);
  if (list.length < 2) return selectSection(list[0] ?? null);
  selectSection(list.includes(last) ? last : list.at(-1));
  ui.selSections = list;
}

export function pickElement(el, kind = 'text', { quiet = false } = {}) {
  ui.picked = el ? { el, kind } : null;
  ui.selection =
    el && kind === 'text'
      ? { edit: el.dataset.edit ?? el.dataset.bound, ...(quiet && { quiet }) }
      : null;
}

export function openPopup() {
  closeCustomCode();
  ui.popup = true;
  ui.popupShut = false;
}

export function autoPopup() {
  if (!ui.popupShut) {
    closeCustomCode();
    ui.popup = true;
  }
}

export function closePopup() {
  ui.popup = false;
}

export function closeWidgetPopup() {
  ui.selection = null;
  ui.popup = false;
}

export function dismissWidgetPopup() {
  closeWidgetPopup();
  ui.popupShut = true;
}

export function showWidget(id, popup = !!id) {
  if (popup) closeCustomCode();
  ui.widget = id;
  ui.popup = popup;
  if (id) ui.multi = [];
  else closePopup();
}

export function openSectionPopup(id) {
  closeCustomCode();
  selectSection(id);
  ui.section = id;
}

export function closeSectionPopup() {
  ui.section = null;
}

export function openMenuItem(path) {
  ui.menuItem = Array.isArray(path) ? path.join('.') : path || null;
}

export function closeMenuItem() {
  ui.menuItem = null;
}

export function openCustomCode(slot) {
  closeSectionPopup();
  closePopup();
  ui.customCode = { slot };
}

export function closeCustomCode() {
  ui.customCode = null;
}

export function deselectSections() {
  ui.section = null;
  ui.selSection = null;
  ui.selSections = [];
}

export function clearAnim() {
  ui.anim = null;
}

export function openElement(el) {
  if (!el || ui.anim?.el === el) return void (ui.anim = null);
  const owner = el.closest('[data-widget]')?.dataset.widget;
  ui.anim = { el, id: el.dataset.anim, key: el.dataset.animKey, owner, scope: null };
}

export function selectText(edit, { quiet = false } = {}) {
  ui.selection = { edit, ...(quiet && { quiet }) };
}

export function hoverElement(el) {
  if (ui.hoverEl !== el) ui.hoverEl = el || null;
}

export function clearPick() {
  pickElement(null);
  hoverElement(null);
}

export function clearSelection() {
  ui.widget = null;
  ui.section = null;
  ui.selSection = null;
  ui.selSections = [];
  ui.selection = null;
  ui.link = null;
  ui.multi = [];
  closePopup();
  if (ui.picked) pickElement(null);
}

export function deselect() {
  ui.selection = null;
  ui.widget = null;
  ui.multi = [];
  ui.section = null;
  ui.selSection = null;
  ui.selSections = [];
  ui.link = null;
  closePopup();
}

export function peekSection(id, from) {
  if (id) {
    if (ui.peek?.id !== id || ui.peek.from !== from) ui.peek = { id, from };
  } else if (ui.peek?.from === from) ui.peek = null;
}

export function hotWidget(id, from) {
  if (id) {
    if (ui.hot?.id !== id || ui.hot.from !== from) ui.hot = { id, from };
  } else if (ui.hot?.from === from) ui.hot = null;
}

export function selectLink(id) {
  ui.link = id;
}

export function setAnchor(id) {
  ui.anchor = id;
}

export function setSecRows(rows) {
  ui.secRows = rows;
}

export function setMod(on) {
  if (ui.mod !== on) ui.mod = on;
}

export const hooks = { reveal: () => {}, settled: async () => {}, clicks: () => {} };

let coming = [];
export function editComing(edit) {
  const p = Promise.resolve().then(edit);
  coming = [...coming, p];
  p.finally(() => (coming = coming.filter((q) => q !== p))).catch(() => {});
  return p;
}
export async function editsLanded() {
  flushPendingCommits();
  while (coming.length) await Promise.allSettled(coming);
}
export const reveal = (id) => hooks.reveal(id);

// Kept in the session so a reload can fall back to it when the address names no form.
export const FORM_TAB_KEY = 'formTab';

export function formPath(id, tabs = [], tab = undefined) {
  if (!id) return '';
  if (tabs.length < 2) return id;
  const open = tabs.some((t) => t.id === tab) ? tab : tabs[0].id;
  return id + '/' + open;
}

export function setForm(path) {
  ui.form = path || '';
  try {
    sessionStorage.setItem(FORM_TAB_KEY, ui.form);
  } catch {
    // no session storage (private mode): the state alone holds it
  }
}

export function closeForm() {
  setForm('');
}
