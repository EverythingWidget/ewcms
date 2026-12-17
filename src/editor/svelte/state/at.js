// Address: `/<page path>/?edit&at=<place>&form=<form>&dialog=<dialog>`. The page is the path.
// A loaded `form` wins over `at`. Old `dialog=` links still open. A picker stays out of the URL.
// Clicks and the address write the same ui fields, so they can't disagree.
import { AREAS, areaOf } from '../../areas.js';
import { ui, selectWidgets, openPopup, openSectionPopup, openMenuItem } from './ui.svelte.js';
import { URL_DIALOGS } from '../dialogs/dialogs.svelte.js';

const encode = (s) => encodeURIComponent(s);
const decode = (parts) => {
  try {
    return parts.map(decodeURIComponent);
  } catch {
    return null;
  }
};

const read = (path) => path.split('.').reduce((o, k) => o?.[k], ui);
function write(path, value) {
  const keys = path.split('.');
  const last = keys.pop();
  keys.reduce((o, k) => o[k], ui)[last] = value;
}

const withAt = (areas) => areas.filter((a) => a.at);

export function parseAt(value, areas = AREAS) {
  if (!value) return { panel: 'areas', edit: false, sub: '' };
  const parts = decode(value.split('/'));
  if (!parts) return null;
  const [head, ...rest] = parts;
  const area = withAt(areas).find((a) => a.at.name === head || a.at.edit === head);
  if (!area) return null;
  const { at } = area;
  const edit = !!area.part || at.edit === head;
  let sub = '';
  if (rest.length) {
    const named = rest.length === 1 && (at.free || at.subs?.includes(rest[0]));
    if (!named || (at.edit && !edit)) return null;
    sub = rest[0];
  } else if (at.subOnly) return parseAt('');
  return { panel: area.id, edit, sub: sub === at.start ? '' : sub };
}

export function formatAt({ panel, edit, sub }, areas = AREAS) {
  const area = withAt(areas).find((a) => a.id === panel);
  if (!area) return '';
  const { at } = area;
  const name = edit && at.edit ? at.edit : at.name;
  return sub && sub !== at.start ? `${name}/${encode(sub)}` : name;
}

export function placeOf(state = ui, areas = AREAS) {
  const area = withAt(areas).find((a) => a.id === state.panel);
  if (!area) return { panel: 'areas', edit: false, sub: '' };
  const { at } = area;
  const edit = !!area.part || (!!at.edit && state.mode === 'edit');
  const value = at.field && (edit || !at.edit) ? read(at.field) : '';
  const valid = at.free ? !!value : at.subs?.includes(value);
  return { panel: area.id, edit, sub: valid ? value : '' };
}

export function applyPlace({ panel, edit, sub }, areas = AREAS) {
  const area = areaOf(panel);
  ui.panel = panel;
  ui.mode = edit ? 'edit' : 'browse';
  if (area?.part) ui.target = { kind: 'part', id: area.id, title: area.label };
  const at = withAt(areas).find((a) => a.id === panel)?.at;
  // the Pages list has no tab (null), a page its own
  if (at?.field) write(at.field, edit || !at.edit ? sub || at.start || '' : null);
}

export function formOfPlace(place, state = ui, areas = AREAS) {
  const at = withAt(areas).find((a) => a.id === place?.panel)?.at;
  return (at?.form && at.form(place.sub, state)) || '';
}

export function hostOf(form, areas = AREAS) {
  if (!form || form.surface === 'popup' || form.surface === 'dialog') return null;
  const key = form.target?.kind === 'named' ? form.target.name : form.target?.kind;
  const area = withAt(areas).find((a) => a.at.forms && Object.hasOwn(a.at.forms, key));
  if (!area) return null;
  const { at } = area;
  const named = at.forms[key];
  const sub = (typeof named === 'function' ? named(form) : named) || form.tab || '';
  return { panel: area.id, edit: !!area.part || !!at.edit, sub: sub === at.start ? '' : sub };
}

const dialogOf = (name) => URL_DIALOGS.find((d) => d.dialog === name);

export function openDialogForm(form, live) {
  const t = form?.target;
  const kind = t?.kind === 'named' ? t.name : t?.kind;
  const entry = kind && URL_DIALOGS.find((d) => d.forms?.includes(kind));
  return !!entry?.open && entry.open(entry.fromForm(form), live) !== false;
}

// a menu item's place in the menu from its parts in header.json: ['header', 1, 'children', 0] is [1, 0]
function menuPlace(base) {
  if (base?.[0] !== 'header') return null;
  const nums = base.filter((p) => typeof p === 'number');
  return nums.length && nums.length <= 2 ? nums : null;
}

export function openPopupForm(form) {
  const t = form?.target;
  if (t?.kind === 'widget') {
    selectWidgets([t.id]);
    openPopup();
  } else if (t?.kind === 'section') openSectionPopup(t.id);
  else if (t?.kind === 'menu-item') {
    const place = menuPlace(t.base);
    const header = hostOf({ target: { kind: 'named', name: 'header' } });
    if (!place || !header) return false;
    applyPlace(header);
    openMenuItem(place);
  } else return false;
  return true;
}

export function dialogOfPlace(place, areas = AREAS) {
  const at = withAt(areas).find((a) => a.id === place?.panel)?.at;
  return (at?.dialog && dialogOf(at.dialog)) || null;
}

export function openArea(place, form, live, areas = AREAS) {
  const entry = dialogOfPlace(place, areas);
  if (!entry) return false;
  entry.open(form ? entry.fromForm(form) : place.sub ? [place.sub] : [], live);
  return true;
}

function openNow(live, stack, areas) {
  let top = null;
  for (const name of [...stack].reverse()) {
    const entry = dialogOf(name);
    const params = entry?.read(live);
    if (!params) continue;
    // a dialog told as a form (Site settings) opens over the place: it is no area's place
    const area = !entry.form && withAt(areas).find((a) => a.at.dialog === name);
    if (area) return { top, area: { id: area.id, entry, params } };
    top ??= { entry, params };
  }
  return { top, area: null };
}

export function parseDialog(value, dialogs = URL_DIALOGS) {
  const [head, ...rest] = String(value || '').split('/');
  const entry = dialogs.find((d) => d.at === head);
  if (!entry) return null;
  if (entry.rest) return { entry, params: [rest.join('/')] };
  const params = decode(rest);
  return params && { entry, params };
}

export function formatDialog(entry, params) {
  const list = [...params];
  while (list.length && !list.at(-1)) list.pop();
  const path = entry.rest ? list : list.map(encode);
  return [entry.at, ...path].join('/');
}

export function openDialogAt(value, live) {
  const parsed = parseDialog(value);
  if (!parsed) return 'unknown';
  const { entry, params } = parsed;
  if (!entry.open) return 'skipped';
  return entry.open(params, live) === false ? 'unavailable' : 'opened';
}

export function dialogNow(live, stack = ui.dialogs, areas = AREAS) {
  const { top } = openNow(live, stack, areas);
  return top && !top.entry.form ? formatDialog(top.entry, top.params) : '';
}

export function writeAt(q, live) {
  const set = (key, value) => (value ? q.set(key, value) : q.delete(key));
  const { top, area } = openNow(live, ui.dialogs, AREAS);
  const shown = area && area.entry.place(area.params);
  const place = shown ? { panel: area.id, edit: false, sub: shown.sub } : placeOf();
  const placed = shown ? '' : formOfPlace(place);
  const asForm = top?.entry.form ? top.entry.form(top.params) : '';
  const form = asForm || (shown ? shown.form : ui.form || placed);
  set('at', formatAt(placed && form === placed ? { ...place, sub: '' } : place));
  set('form', form);
  set('dialog', top && !top.entry.form ? formatDialog(top.entry, top.params) : '');
}
