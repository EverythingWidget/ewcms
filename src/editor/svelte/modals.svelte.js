import { tick, untrack } from 'svelte';
import { ui } from './ui.svelte.js';
import { pageFileOf, sourceIdOf, templateFile } from '../../render/files.js';

export const MODALS = [
  'publish',
  'media',
  'sources',
  'widgets',
  'addPage',
  'makeSynced',
  'pageSettings',
  'itemModal',
  'previewModal',
  'saveFailed',
  'unsavedEdits',
  'firstRun',
  'about',
];

export function pushed(stack, name) {
  const at = stack.indexOf(name);
  return at < 0 ? [...stack, name] : stack.slice(0, at + 1);
}

export function popped(stack, name) {
  const at = stack.indexOf(name);
  return at < 0 ? stack : stack.slice(0, at);
}

export const isOpen = (name) => ui.modals.includes(name);

export const topModal = () => ui.modals.at(-1) ?? null;

const IN_UI = ['media', 'sources'];
let args = $state.raw({});

export const argsOf = (name) => args[name] ?? null;

export function openModal(name, params) {
  if (!MODALS.includes(name)) throw new Error(`Unknown modal: ${name}`);
  if (params !== undefined) {
    if (IN_UI.includes(name)) ui[name] = params;
    else args = { ...args, [name]: params };
  }
  ui.modals = pushed(ui.modals, name);
}

export function closeModal(name = topModal()) {
  if (name) ui.modals = popped(ui.modals, name);
}

export const openPublish = () => openModal('publish');
export const openFirstRun = () => openModal('firstRun');
export const openAbout = () => openModal('about');

let sourcesReveal = false;
export const takeSourcesReveal = () => {
  const v = sourcesReveal;
  sourcesReveal = false;
  return v;
};

export const openSources = ({ file = '', index = 0, edit = null } = {}) => {
  sourcesReveal = Boolean(file);
  return openModal('sources', { file, index, property: '', edit });
};

export const openWidgets = ({ at = 0, types = [], onpick, ...rest }) =>
  openModal('widgets', { at, types, onpick, ...rest });

export const openAddPage = () => openModal('addPage', {});

export const openPageSettings = (params) => openModal('pageSettings', params);
export const openMakeSynced = ({ file, at }) => openModal('makeSynced', { file, at });

export const openItemModal = (params) =>
  openModal('itemModal', { at: undefined, id: '', ...params });

export const openPreviewModal = ({ id, onpick }) => openModal('previewModal', { id, onpick });

export const openSaveFailed = ({ message, files = [] }) =>
  openModal('saveFailed', { message, files });

export const openUnsavedEdits = ({ t, page = '', files = [], onrestore, ondiscard }) =>
  openModal('unsavedEdits', { t, page, files, onrestore, ondiscard });

const dialogs = {};
let mounted = $state(0);

export function modal(name, { onopen = null, ready = null } = {}) {
  return (dialog) => {
    dialogs[name] = { dialog, onopen, ready };
    const onclose = () => !dialog.open && closeModal(name);
    dialog.addEventListener('close', onclose);
    const bump = () => untrack(() => mounted++);
    bump();
    return () => {
      dialog.removeEventListener('close', onclose);
      if (dialogs[name]?.dialog === dialog) delete dialogs[name];
      bump();
    };
  };
}

export function syncModals() {
  mounted;
  const shown = [];
  for (const name of ui.modals) {
    const d = dialogs[name];
    if (!d || (d.ready && !d.ready())) break;
    shown.push(name);
  }
  untrack(() => arrange(shown, dialogs));
}

export function arrange(names, all) {
  for (const [name, { dialog }] of Object.entries(all))
    if (!names.includes(name) && dialog.open) dialog.close();
  let again = false;
  for (const name of names) {
    const { dialog, onopen } = all[name];
    if (dialog.open && !again) continue;
    const fresh = !dialog.open;
    if (!fresh) dialog.close();
    dialog.showModal();
    again = true;
    if (fresh && onopen) tick().then(() => dialog.open && onopen(dialog));
  }
}

export const itemId = (it, index) => it?.id || String(index + 1);

const targetFile = (t) =>
  t?.kind === 'page' && t.pid
    ? pageFileOf(t.pid)
    : t?.kind === 'item-template'
      ? templateFile(t.id)
      : '';

/**
 * The dialogs that show something have a URL: `?edit&at=<place>&dialog=<at>[/<param>…]`, read by
 * src/editor/svelte/at.js. A dialog that confirms or runs an action (Publish, Add page, Make synced,
 * Unsaved edits, Save failed, First run, a delete confirm) has none, so a reload never reopens a
 * half-done action. Each entry declares its own:
 *   modal   its name in the open list above (the URL shows the top one that has an entry)
 *   at      its name in the URL; `rest`: one param taking all the rest of the path (slashes and all)
 *   read    (live) its params now, as a list; null when this one can't be told in a URL
 *   open    (params, live) opens it again from its params; false when it can't be opened here.
 *           Left out: a dialog that needs the code that opened it (a picker's callback) is
 *           named in the URL but not reopened from it
 */
export const URL_DIALOGS = [
  {
    modal: 'sources',
    at: 'sources',
    read(live) {
      const { file, index, property } = ui.sources;
      if (!file) return [];
      const list = live.current(file)?.items;
      const item = Array.isArray(list) && list[index];
      return item ? [sourceIdOf(file), itemId(item, index), property] : [sourceIdOf(file)];
    },
    open([source = '', item = '', property = ''], live) {
      const file = source && `sources/${source}.json`;
      const list = file && live.current(file)?.items;
      const at = Array.isArray(list) ? list.findIndex((it, i) => itemId(it, i) === item) : -1;
      openModal('sources', { file, index: Math.max(at, 0), property, edit: null });
    },
  },
  {
    modal: 'media',
    at: 'media',
    rest: true,
    read: () => [ui.media.key],
    open: ([key = '']) => openModal('media', { ...ui.media, key, pick: '', multi: null }),
  },
  { modal: 'about', at: 'about', read: () => [], open: () => openModal('about') },
  {
    modal: 'pageSettings',
    at: 'page-settings',
    // the settings of the page in the path; one opened from another row of the Pages list is not
    read: () => (args.pageSettings?.file === targetFile(ui.target) ? [] : null),
    open() {
      const { target } = ui;
      const file = targetFile(target);
      if (!file) return false;
      openModal('pageSettings', target.kind === 'page' ? { file, title: target.title } : { file });
    },
  },
  { modal: 'widgets', at: 'widgets', read: () => [] },
  { modal: 'previewModal', at: 'preview', read: () => [] },
];
