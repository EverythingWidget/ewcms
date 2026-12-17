// Where the editor is, as an address: `/<page path>/?edit&at=<place>&form=<form>&dialog=<dialog>`.
//   at      where you are: an area and its sub-place (`pages`, `theme/typography`); never a form
//   form    the open form, down to its tab and field (`wdg-ab7l/layout/width`, forms/resolve.js);
//           on a loaded address it wins: an inline form moves `at` to the area that draws it (#174)
//   dialog  what is open on top: a dialog that shows something (`sources/people/noor/title`)
// The page itself is the path, so there is no page param; no `at` is the Areas list.
// Each area (areas.js `at`) and each dialog (dialogs.svelte.js URL_DIALOGS) declares its own names,
// so nothing here names one. A pure part (parse and format a string) and a part that reads and
// writes the ui state; the clicks and this go through the same ui fields, so a URL and a click
// can't end in different states.
import { AREAS, areaOf } from '../../areas.js';
import { ui } from './ui.svelte.js';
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

/** `at` in, a place out: { panel, edit, sub }; null for a name no area knows. */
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

/** A place in, its `at` out; the sub-place the area starts on is left out. */
export function formatAt({ panel, edit, sub }, areas = AREAS) {
  const area = withAt(areas).find((a) => a.id === panel);
  if (!area) return '';
  const { at } = area;
  const name = edit && at.edit ? at.edit : at.name;
  return sub && sub !== at.start ? `${name}/${encode(sub)}` : name;
}

/** The place the ui shows now. */
export function placeOf(state = ui, areas = AREAS) {
  const area = withAt(areas).find((a) => a.id === state.panel);
  if (!area) return { panel: 'areas', edit: false, sub: '' };
  const { at } = area;
  const edit = !!area.part || (!!at.edit && state.mode === 'edit');
  const value = at.field && (edit || !at.edit) ? read(at.field) : '';
  const valid = at.free ? !!value : at.subs?.includes(value);
  return { panel: area.id, edit, sub: valid ? value : '' };
}

/** A place onto the ui: the panel, the mode it implies and its sub-place. */
export function applyPlace({ panel, edit, sub }, areas = AREAS) {
  const area = areaOf(panel);
  ui.panel = panel;
  ui.mode = edit ? 'edit' : 'browse';
  if (area?.part) ui.target = { kind: 'part', id: area.id, title: area.label };
  const at = withAt(areas).find((a) => a.id === panel)?.at;
  // the Pages list has no tab (null), a page its own
  if (at?.field) write(at.field, edit || !at.edit ? sub || at.start || '' : null);
}

/** The place an inline form is drawn in (the area whose `at.forms` names it); null for a popup, a dialog or a form no area draws. */
export function hostOf(form, areas = AREAS) {
  if (!form || form.surface === 'popup' || form.surface === 'dialog') return null;
  const key = form.target?.kind === 'named' ? form.target.name : form.target?.kind;
  const area = withAt(areas).find((a) => a.at.forms && Object.hasOwn(a.at.forms, key));
  if (!area) return null;
  const { at } = area;
  const sub = at.forms[key] || form.tab || '';
  return { panel: area.id, edit: !!area.part || !!at.edit, sub: sub === at.start ? '' : sub };
}

const dialogOf = (name) => URL_DIALOGS.find((d) => d.dialog === name);

/** `dialog` in, { entry, params } out; null for a name no dialog has. */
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

/** Opens the dialog an address names: 'opened', 'skipped' (it can't be reopened from a link), 'unavailable' or 'unknown'. */
export function openDialogAt(value, live) {
  const parsed = parseDialog(value);
  if (!parsed) return 'unknown';
  const { entry, params } = parsed;
  if (!entry.open) return 'skipped';
  return entry.open(params, live) === false ? 'unavailable' : 'opened';
}

/** The dialog the URL shows: the top open one that has an address and can be told in it. */
export function dialogNow(live, stack = ui.dialogs) {
  for (const name of [...stack].reverse()) {
    const entry = dialogOf(name);
    const params = entry?.read(live);
    if (params) return formatDialog(entry, params);
  }
  return '';
}

/** Puts the place, the open form and the dialog into the address' params. */
export function writeAt(q, live) {
  const set = (key, value) => (value ? q.set(key, value) : q.delete(key));
  set('at', formatAt(placeOf()));
  set('form', ui.form);
  set('dialog', dialogNow(live));
}
