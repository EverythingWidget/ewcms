import { tick, untrack } from 'svelte';
import { ui } from './ui.svelte.js';

export const MODALS = [
  'publish',
  'media',
  'sources',
  'widgets',
  'addPage',
  'makeSynced',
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

// one-shot: persist must not reopen the detail after a refresh (the list is the default)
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

export const openAddPage = ({ level = '', linked = true } = {}) =>
  openModal('addPage', { level, linked });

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
