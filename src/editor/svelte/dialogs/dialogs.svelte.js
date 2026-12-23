import { tick, untrack } from 'svelte';
import { ui } from '../state/ui.svelte.js';
import { pageFileOf, sourceIdOf, templateFile, templateIdOf } from '../../../render/content/files.js';

export const DIALOGS = [
  'publish',
  'media',
  'sources',
  'widgets',
  'addPage',
  'makeSynced',
  'pageSettings',
  'siteSettings',
  'itemDialog',
  'previewDialog',
  'saveFailed',
  'unsavedEdits',
  'switchUnsaved',
  'missingTranslation',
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

export const isOpen = (name) => ui.dialogs.includes(name);

export const topDialog = () => ui.dialogs.at(-1) ?? null;

const IN_UI = ['media', 'sources'];
let args = $state.raw({});

export const argsOf = (name) => args[name] ?? null;

export function openDialog(name, params) {
  if (!DIALOGS.includes(name)) throw new Error(`Unknown dialog: ${name}`);
  if (params !== undefined) {
    if (IN_UI.includes(name)) ui[name] = params;
    else args = { ...args, [name]: params };
  }
  ui.dialogs = pushed(ui.dialogs, name);
}

export function closeDialog(name = topDialog()) {
  if (name) ui.dialogs = popped(ui.dialogs, name);
}

export const openPublish = () => openDialog('publish');
export const openFirstRun = () => openDialog('firstRun');
export const openAbout = () => openDialog('about');

let sourcesReveal = false;
export const takeSourcesReveal = () => {
  const v = sourcesReveal;
  sourcesReveal = false;
  return v;
};

export const openSources = ({ file = '', index = 0, edit = null } = {}) => {
  sourcesReveal = Boolean(file);
  return openDialog('sources', { file, index, property: '', edit, tab: 'items' });
};

export const openWidgets = ({ at = 0, types = [], onpick, ...rest }) =>
  openDialog('widgets', { at, types, onpick, ...rest });

export const openAddPage = () => openDialog('addPage', {});

export const openPageSettings = (params) => openDialog('pageSettings', params);
export const openSiteSettings = (tab = '') => openDialog('siteSettings', { tab });
export const openMakeSynced = ({ file, at }) => openDialog('makeSynced', { file, at });

export const openItemDialog = (params) =>
  openDialog('itemDialog', { at: undefined, id: '', ...params });

export const openPreviewDialog = ({ id, onpick }) => openDialog('previewDialog', { id, onpick });

export const openSaveFailed = ({ message, files = [] }) =>
  openDialog('saveFailed', { message, files });

export const openUnsavedEdits = ({ t, page = '', files = [], onrestore, ondiscard }) =>
  openDialog('unsavedEdits', { t, page, files, onrestore, ondiscard });

export const openSwitchUnsaved = ({ onsave, ondiscard, oncancel }) =>
  openDialog('switchUnsaved', { onsave, ondiscard, oncancel });

export const openMissingTranslation = ({ lang, oncreate, oncancel }) =>
  openDialog('missingTranslation', { lang, oncreate, oncancel });

const dialogs = {};
let mounted = $state(0);

export function attachDialog(name, { onopen = null, ready = null } = {}) {
  return (dialog) => {
    dialogs[name] = { dialog, onopen, ready };
    const onclose = () => !dialog.open && closeDialog(name);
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

export function syncDialogs() {
  mounted;
  const shown = [];
  for (const name of ui.dialogs) {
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

const PAGE_FILE = /^pages\/(pag-[a-z0-9]+)\.json$/;

const targetFile = (t) =>
  t?.kind === 'page' && t.pid
    ? pageFileOf(t.pid)
    : t?.kind === 'item-template'
      ? templateFile(t.id)
      : '';

/**
 * A dialog that confirms or runs an action has no URL, so a reload never reopens it
 * half-done. One that needs the code that opened it is named but not reopened.
 * Old `dialog=` links still open.
 */
export const URL_DIALOGS = [
  {
    dialog: 'sources',
    at: 'sources',
    read(live) {
      const { file, index, property, tab } = ui.sources;
      if (!file) return [];
      if (tab === 'properties') return [sourceIdOf(file), '', '', 'properties'];
      const list = live.current(file)?.items;
      const item = Array.isArray(list) && list[index];
      return item ? [sourceIdOf(file), itemId(item, index), property] : [sourceIdOf(file)];
    },
    place: ([source = '', item = '', property = '', tab = '']) =>
      tab === 'properties'
        ? { sub: '', form: ['source', encodeURIComponent(source), 'properties'].join('/') }
        : item
          ? {
              sub: '',
              form: ['source', source, 'items', item, property]
                .filter(Boolean)
                .map(encodeURIComponent)
                .join('/'),
            }
          : { sub: source, form: '' },
    fromForm: ({ target, field = '' }) =>
      target.kind === 'source-properties'
        ? [target.source, '', '', 'properties']
        : [target.source, target.item, field],
    open([source = '', item = '', property = '', tab = ''], live) {
      const file = source && `sources/${source}.json`;
      const list = file && live.current(file)?.items;
      const at = Array.isArray(list) ? list.findIndex((it, i) => itemId(it, i) === item) : -1;
      openDialog('sources', {
        file,
        index: Math.max(at, 0),
        property,
        edit: null,
        tab: tab === 'properties' ? 'properties' : 'items',
      });
    },
  },
  {
    dialog: 'media',
    at: 'media',
    rest: true,
    read: () => (ui.media.pick || ui.media.multi ? null : [ui.media.key]),
    place: ([key = '']) => ({ sub: '', form: key ? ['media', key].join('/') : '' }),
    fromForm: ({ target }) => [target.key],
    open: ([key = '']) => openDialog('media', { ...ui.media, key, pick: '', multi: null }),
  },
  ...[
    ['addPage', 'add-page', openAddPage],
    ['publish', 'publish', openPublish],
    ['about', 'about', openAbout, 'about'],
  ].map(([dialog, name, open, at]) => ({
    dialog,
    at,
    read: () => [],
    form: () => name,
    forms: [name],
    fromForm: () => [],
    open: () => open(),
  })),
  {
    dialog: 'pageSettings',
    at: 'page-settings',
    read: () => {
      const file = args.pageSettings?.file;
      const id = PAGE_FILE.exec(file || '')?.[1] || templateIdOf(file);
      return id ? [id] : null;
    },
    form: ([id]) => id,
    forms: ['page-settings', 'template'],
    fromForm: ({ target }) => [target.id],
    open([id = '']) {
      const { target } = ui;
      const file = id
        ? templateIdOf(templateFile(id))
          ? templateFile(id)
          : pageFileOf(id)
        : targetFile(target);
      if (!file) return false;
      if (templateIdOf(file)) return openDialog('pageSettings', { file });
      const title = target?.kind === 'page' && targetFile(target) === file ? target.title : '';
      openDialog('pageSettings', { file, title });
    },
  },
  {
    dialog: 'siteSettings',
    read: () => [args.siteSettings?.tab || 'general'],
    form: ([tab]) => ['site-settings', tab || 'general'].join('/'),
    forms: ['site-settings'],
    fromForm: ({ tab }) => [tab || ''],
    open: ([tab = '']) => openSiteSettings(tab),
  },
  { dialog: 'widgets', at: 'widgets', read: () => [] },
  { dialog: 'previewDialog', at: 'preview', read: () => [] },
];
