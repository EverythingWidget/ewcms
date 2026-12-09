/**
 * Page layout edits in the store: sections and their widgets added, duplicated, moved,
 * removed and placed (src/render/layout/index.js). Each is one undo step. Adding, duplicating,
 * moving and removing are `structure` changes: the preview renders the sections they touch
 * again (src/editor/layout-sync.js); placing a widget or changing a section's settings it
 * follows by itself, through the elements' classes and CSS variables.
 */
import { DEFAULTS } from '../render/defaults.js';
import { tidyBackground } from '../render/layout/background.js';
import {
  MAX_MIN_ROWS,
  COLS,
  MCOLS,
  HEIGHTS,
  fitRows,
  minRowsOf,
  phoneMinRowsOf,
  phoneHeightOf,
  phoneRowsOf,
  rowsOf,
  halfArea,
  hasPhoneArea,
  autoFollowLink,
  autoFollowUnder,
  pickFlushLeader,
  linkOf,
  makesLoop,
  newWidget,
  newSection,
  phoneAreaOf,
  phoneStack,
  placeOf,
  baseOf,
  phoneOf,
  setBase,
  setPhone,
  storesRows,
} from '../render/layout/index.js';
import { resolveRows } from '../render/layout/flow.js';
import { idsOf, newId } from '../render/layout/ids.js';
import { fitSource } from '../render/layout/source.js';
import { WIDGET_TYPES } from '../widgets/index.js';
import {
  contentFromFiles,
  isTemplate,
  pageIdOf,
  paramsOf,
  syncedFile,
  templateIdOf,
} from '../render/files.js';

const listOf = (store, file) => {
  const list = store.get(file, '/sections');
  return Array.isArray(list) ? structuredClone(list) : [];
};
const write = (store, file, list, structure = true) =>
  store.set(file, '/sections', list, { source: 'panel', structure });

/**
 * Cells a duplicate is shifted from its original: right and down, or left when it would pass
 * the section's last column (Squarespace-style: a visible copy you can pick up; no re-layout).
 */
export const DUP_SHIFT = 2;

/**
 * The shared column shift for `areas` ({ col, span }) so each stays inside `cols`: `DUP_SHIFT`
 * right when every one fits, that many left when not, then clamped so none pass column 1.
 */
export function shiftCol(areas, cols, shift = DUP_SHIFT) {
  const list = Array.isArray(areas) && areas.length ? areas : [{ col: 1, span: 1 }];
  const overflow = list.some((a) => a.col + shift + a.span - 1 > cols);
  let dx = overflow ? -shift : shift;
  const left = Math.min(...list.map((a) => a.col));
  if (left + dx < 1) dx = 1 - left;
  return dx;
}

/** The row of an area as the preview shows it (`shown[id]`), else as stored. */
function shownRow(id, stored, shown) {
  const s = shown?.[id];
  return Number.isInteger(s?.row) && s.row >= 1 ? s.row : stored;
}

/**
 * A section's stored rows made to agree with its links (src/render/layout/links.js): a linked
 * widget's stored row is its leader's stored bottom + 1 + its gap (desktop; on the phone grid
 * for widgets with a phone area and link of their own), so the page's first render (before
 * rows.js measures, or without JS) already has every follower below its leader.
 */
/**
 * The first edit of a section's phone layout: every widget still in its default phone stack
 * (grid.js phoneStack) gets that place as its own (its area and link), so the one edited
 * leaves the stack without the others moving. An item template's (`file` a template's) has no
 * stack: a widget without a phone area shows its desktop area halved (and its link, the gap
 * halved: src/widgets/list/item-grid.js), and gets that as its own.
 */
function ownPhoneLayout(section, file) {
  if (templateIdOf(file)) {
    for (const widget of section.widgets || []) {
      if (!widget?.id || widget.layout?.phone === null || hasPhoneArea(phoneOf(widget))) continue;
      const link = linkOf(widget, true);
      setPhone(widget, { ...halfArea(baseOf(widget)), ...(link && { link }) });
    }
    return;
  }
  const stack = phoneStack(section.widgets);
  for (const widget of section.widgets || []) {
    const s = stack.get(widget.id);
    if (s) setPhone(widget, { ...s.area, ...(s.link && { link: s.link }) });
  }
}

function settleLinks(section) {
  const widgets = section.widgets || [];
  const desk = resolveRows(
    widgets.map((widget) => ({ id: widget.id, ...placeOf(baseOf(widget)), link: linkOf(widget) })),
    1,
  ).at;
  const own = widgets.filter((widget) => hasPhoneArea(phoneOf(widget)));
  const phone = resolveRows(
    own.map((widget) => ({
      id: widget.id,
      ...placeOf(phoneOf(widget), MCOLS),
      link: linkOf(widget, true),
    })),
    1,
  ).at;
  for (const widget of widgets) {
    if (linkOf(widget) && desk[widget.id]) setBase(widget, { row: desk[widget.id].row });
    if (linkOf(widget, true) && phone[widget.id]) setPhone(widget, { row: phone[widget.id].row });
  }
  return section;
}

/**
 * Section `at` replaced by `section` (its links settled; its rows are down to its lowest widget,
 * so none are stored): no new render. key: typing in one field (a number) coalesces into one undo step (store.js).
 */
const writeSection = (store, file, at, section, key) => {
  // a Rows / Aspect widget's rows whole numbers from 1, its phone area's too (grid.js fitRows)
  for (const widget of section.widgets || []) fitRows(widget);
  settleLinks(section);
  return store.set(file, `/sections/${at}`, section, { source: 'panel', key });
};

/** A copy of a section ('sec') or widget ('wdg') with new ids (taken: the page's ids, the new ones added). */
function copyOf(item, kind, taken) {
  const copy = structuredClone(item);
  copy.id = newId(kind, taken);
  // a section's widgets get new ids, and their links follow the copies (a link to the original
  // widget would follow another section's: the page fails its check and the preview keeps the old)
  const ids = {};
  for (const widget of copy.widgets || []) widget.id = ids[widget.id] = newId('wdg', taken);
  for (const widget of copy.widgets || [])
    for (const k of ['base', 'phone']) {
      const link = widget.layout?.[k]?.link;
      if (link?.to) link.to = ids[link.to] ?? link.to;
    }
  return copy;
}

/**
 * A widget added from the editor (Add widget, a new section's, the preview's): Rows, NEW_ROWS
 * tall and NEW_SPAN columns wide (the grid's columns when fewer), at `pos` (col 1, row 1 default).
 * A type's own `added` ({ span?: n | 'all', rows?, size?, aspect? }) overrides them (the hero:
 * all, a screen; a Video: Aspect 16:9).
 */
export const NEW_ROWS = 6;
export const NEW_SPAN = 40;
function addedWidget(type, taken, pos = {}) {
  const widget = newWidget(type, taken, pos);
  const own = WIDGET_TYPES[type]?.added || {};
  const span = own.span === 'all' ? COLS : Math.min(own.span || NEW_SPAN, COLS);
  // content-sized types (text, button, form, lists, Embed): Auto (the default, left out), their
  // rows measured on the page; Aspect (a Video or Map): its ratio; the others Rows (first: an
  // area keeps its rows only on Rows / Aspect)
  if (own.size === 'auto') {
    delete widget.size;
    delete widget.aspect;
    setBase(widget, { span, ...pos });
  } else if (own.size === 'aspect') {
    widget.size = 'aspect';
    if (own.aspect) widget.aspect = own.aspect;
    setBase(widget, { span, rows: own.rows || NEW_ROWS, ...pos });
  } else {
    widget.size = 'rows';
    setBase(widget, { span, rows: own.rows || NEW_ROWS, ...pos });
  }
  return widget;
}

/** A new section at index `at` (default: the end), holding a new widget of `type` when given. */
export function addSection(store, file, type, at) {
  const list = listOf(store, file);
  const taken = idsOf(list);
  const widgets = type ? [addedWidget(type, taken)] : [];
  list.splice(at ?? list.length, 0, newSection(taken, widgets));
  return write(store, file, list);
}

/** A copy of section `at` (new ids), right after it. */
export function duplicateSection(store, file, at) {
  const list = listOf(store, file);
  if (list[at]?.synced) return false; // a synced section is on a page once (Add section adds it again)
  list.splice(at + 1, 0, copyOf(list[at], 'sec', idsOf(list)));
  return write(store, file, list);
}

// ---------------------------------------------------------------- synced sections
/**
 * Synced sections (src/render/files.js): a page holds { id, synced, enabled? } where the section
 * was; its content is the synced file's, edited there. Each change here is one undo step on the
 * page (the synced file itself is made and removed by POST /__editor/synced, not by undo).
 */

/** A synced section's file data made from section `at` of `file` ({ kind, name, sections }): for POST /synced add. */
export function syncedDocOf(store, file, at, name) {
  const { enabled: _off, ...section } = structuredClone(listOf(store, file)[at] ?? {}); // eslint-disable-line no-unused-vars
  return { kind: 'synced', name: String(name).trim(), sections: [section] };
}

/** Make synced: section `at` becomes a reference to synced section `id` (made from it), its place and Hide kept. */
export function makeSynced(store, file, at, id) {
  const list = listOf(store, file);
  const s = list[at];
  if (!s || s.synced) return false;
  list[at] = { id: s.id, synced: id, ...(s.enabled === false ? { enabled: false } : {}) };
  return write(store, file, list);
}

/** Duplicate: a synced section's file data copied (its section's ids new), named "<name> copy". */
export function syncedCopyOf(doc) {
  const { version: _v, ...rest } = structuredClone(doc ?? {}); // eslint-disable-line no-unused-vars
  const section = rest.sections?.[0];
  return {
    ...rest,
    name: `${rest.name || 'Synced section'} copy`,
    sections: section ? [copyOf(section, 'sec', idsOf([section]))] : [],
  };
}

/** Synced section `id` added at index `at` (default: the end) under a new section id. */
export function addSyncedSection(store, file, id, at) {
  const list = listOf(store, file);
  list.splice(at ?? list.length, 0, { id: newId('sec', idsOf(list)), synced: id });
  return write(store, file, list);
}

/**
 * Detach: the reference at `at` becomes a page section of its own, a copy of the synced one with
 * new ids (the page's Hide kept); the synced section and its other pages are untouched.
 */
export function detachSynced(store, file, at) {
  const list = listOf(store, file);
  const ref = list[at];
  const own = ref?.synced && store.get(syncedFile(ref.synced), '/sections/0');
  if (!own) return false;
  const { enabled: _off, ...section } = own; // eslint-disable-line no-unused-vars
  const taken = idsOf(list);
  const copy = copyOf(section, 'sec', taken);
  if (ref.enabled === false) copy.enabled = false;
  list[at] = copy;
  return write(store, file, list);
}

/** Section `from` moved to index `to`. */
export function moveSection(store, file, from, to) {
  const list = listOf(store, file);
  if (to < 0 || to >= list.length || from === to) return false;
  list.splice(to, 0, ...list.splice(from, 1));
  return write(store, file, list);
}

/** Section `at` removed. */
/** The sections with ids `ids` removed: one undo step (their widgets go with them). */
export function removeSections(store, file, ids) {
  const list = listOf(store, file);
  const gone = list.filter((s) => ids.includes(s?.id));
  if (!gone.length) return false;
  return writeDropMain(
    store,
    file,
    list.filter((s) => !ids.includes(s?.id)),
    gone.flatMap((s) => (s?.widgets || []).map((widget) => widget?.id)),
  );
}

export function removeSection(store, file, at) {
  const list = listOf(store, file);
  const [gone] = list.splice(at, 1);
  return writeDropMain(
    store,
    file,
    list,
    (gone?.widgets || []).map((widget) => widget?.id),
  );
}

/**
 * Section `at`'s settings (name, height, width, enabled) changed
 * by `patch` (a key set to undefined is removed);
 * key: see writeSection.
 */
export function setSection(store, file, at, patch, key) {
  const next = { ...listOf(store, file)[at], ...patch };
  // (a default is left out: src/render/defaults.js)
  for (const k of Object.keys(patch))
    if (patch[k] === undefined || patch[k] === DEFAULTS.section[k]) delete next[k];
  return writeSection(store, file, at, tidyPhone(next), key);
}

/**
 * A section's background image changed (the section pop-up's Style tab): `patch` merged into
 * section.background ({ image, fit, shade, place, tile }: src/render/layout/background.js), a
 * value equal to its default (or undefined) left out, a tile only while the fit is repeat, no
 * background without an image (an image removed: the whole background goes). A new image or fit
 * renders the section again (structure: its markup changes, layout-sync.js keyOf); a shade,
 * place or tile is a CSS variable the preview applies by itself. key: one undo step per drag of
 * the Shade or Tile slider (store.js coalescing).
 */
export function setSectionBackground(store, file, at, patch, key) {
  const was = store.get(file, `/sections/${at}/background`);
  const next = { ...(was && typeof was === 'object' ? was : {}), ...patch };
  for (const k of Object.keys(next)) if (next[k] === undefined) delete next[k];
  const s = { background: next };
  tidyBackground(s);
  const markup = (b) => JSON.stringify([b?.image ?? null, b?.fit ?? null]);
  return store.set(file, `/sections/${at}/background`, s.background, {
    source: 'panel',
    key,
    structure: markup(was) !== markup(s.background),
  });
}

/**
 * Section `at` shown or hidden (the section card's eye): visible (no "enabled", the default)
 * becomes enabled: false (off the public page, hidden in the preview), hidden becomes visible.
 */
export function toggleSection(store, file, at) {
  const off = listOf(store, file)[at]?.enabled === false;
  return setSection(store, file, at, { enabled: off ? undefined : false });
}

/** Its phone rows only while its phone height is custom; no empty `phone`. */
function tidyPhone(s) {
  if (!s.phone || typeof s.phone !== 'object') return s;
  const m = { ...s.phone };
  if (phoneHeightOf(s) !== 'custom') delete m.rows;
  if (Object.keys(m).length) s.phone = m;
  else delete s.phone;
  return s;
}

/**
 * A section's height on phones (section.phone.height), its desktop height untouched; undefined:
 * its own is removed, the phone follows the desktop again. Custom: its phone rows to start from
 * (its own, the desktop's halved, or its content's on the phone grid). One undo step.
 */
export function setPhoneHeight(store, file, at, height) {
  const s = listOf(store, file)[at];
  if (!s || (height !== undefined && !HEIGHTS.includes(height))) return false;
  if (height === s.phone?.height) return false;
  const phone = { ...s.phone, height };
  if (height === undefined) delete phone.height;
  if (height === 'custom' && !Number.isInteger(phone.rows?.min))
    phone.rows = { min: Math.ceil(minRowsOf(s) / 2) || phoneRowsOf(s) };
  return setSection(store, file, at, { phone });
}

/**
 * A Custom section whose content now reaches below its rows (a widget dragged or resized past
 * its bottom): its rows become its content's, so they stay when the widget moves back up (the
 * phone's own rows on the phone). Only ever grows. In place, part of the move's undo step.
 */
function grow(section, content, phone = false, file = '') {
  // an item template's phone rows are its desktop rows halved (it has no phone rows of its own)
  if (phone && templateIdOf(file)) {
    const min = minRowsOf(section);
    if (min && content > Math.ceil(min / 2))
      section.rows = { min: Math.min(MAX_MIN_ROWS, content * 2) };
    return;
  }
  const now = phone ? phoneMinRowsOf(section) : minRowsOf(section);
  if (!now || content <= now) return;
  const rows = Math.min(MAX_MIN_ROWS, content);
  if (phone) section.phone = { ...section.phone, rows: { min: rows } };
  else section.rows = { min: rows };
}

/**
 * A Custom section's rows set from the preview (its bottom edge dragged, or its Rows field):
 * `rows` on the desktop grid, or on the phone's (phone: its own phone rows, phone.rows.min; the
 * desktop's are untouched). Clamped to 1..MAX_MIN_ROWS; false when it isn't Custom or nothing
 * changed. One undo step (key: a field's typing coalesces).
 */
export function setSectionRows(store, file, at, rows, { phone = false, key } = {}) {
  const s = listOf(store, file)[at];
  if (!s || (phone ? phoneHeightOf(s) : s.height) !== 'custom' || !Number.isFinite(rows))
    return false;
  const n = Math.min(MAX_MIN_ROWS, Math.max(1, Math.round(rows)));
  if (phone) {
    if (n === s.phone?.rows?.min) return false;
    return setSection(store, file, at, { phone: { ...s.phone, rows: { min: n } } }, key);
  }
  if (n === s.rows?.min) return false;
  return setSection(store, file, at, { rows: { min: n } }, key);
}

/**
 * The first free row below every widget of a section: where each one is now (`shown`: { id:
 * { row, rows } }, the preview's rows.js measured, so a follower's row and an auto widget's
 * real height count), else as stored (an auto widget stores no rows: it counts as GUESS rows,
 * about a heading's).
 */
const GUESS = 8;
/** Each widget's area as it sits now (`shown` as for below: measured rows when the preview has them). */
function shownAreas(section, shown = {}) {
  return (section.widgets || []).map((widget) => {
    const p = placeOf(baseOf(widget));
    const s = shown[widget.id];
    const measured = Number.isInteger(s?.row) && Number.isInteger(s?.rows) && s.rows > 0;
    return {
      id: widget.id,
      col: p.col,
      span: p.span,
      row: measured ? s.row : p.row,
      rows: measured ? s.rows : (baseOf(widget).rows ?? GUESS),
      layer: Number.isInteger(widget.layer) ? widget.layer : 0,
    };
  });
}
const below = (section, shown = {}) =>
  Math.max(0, ...shownAreas(section, shown).map((a) => a.row + a.rows - 1)) + 1;

/**
 * A widget that lands flush under another (its top on the other's bottom, sharing a column)
 * starts out following it with gap 0, as one the editor places by hand (auto-follow.js): the
 * link to store on `widget`, set at its place, in `section` (it is not in its widgets yet), or
 * undefined when nothing is flush above it.
 */
function flushLink(section, widget, shown) {
  const to = pickFlushLeader(
    widget.id,
    placeOf(baseOf(widget)),
    shownAreas(section, shown),
    section.widgets || [],
  );
  return to ? { to, gap: 0 } : undefined;
}

/** A new widget of `type` in section `at` (addedWidget's size), below its other widgets, following the one it lands flush under. */
export function addWidget(store, file, at, type, { shown } = {}) {
  const list = listOf(store, file);
  const section = list[at];
  const first = !section.widgets?.length;
  const widget = addedWidget(type, idsOf(list), { col: 1, row: first ? 1 : below(section, shown) });
  const content = contentFromFiles(store.current);
  // its texts in the site's language when its type has them ("nl": Dutch; F62)
  const lang = String(content.site?.lang || '')
    .toLowerCase()
    .split('-')[0];
  Object.assign(widget, structuredClone(WIDGET_TYPES[type]?.added?.lang?.[lang] || {}));
  // a new List starts on None (its empty state) until a source is picked; another widget's
  // default source only when the site has that list (not "people" on a site without one)
  if (WIDGET_TYPES[type]?.list || !Array.isArray(content.sources?.[widget.source?.from]))
    delete widget.source;
  // its source fitted to the page: From URL matches this page's params, or can't be here
  if (widget.source) {
    const id = pageIdOf(file) || '';
    const fit = fitSource(widget.source, {
      list: !!WIDGET_TYPES[type]?.list,
      params: isTemplate(id) ? paramsOf(id) : [],
      content,
    });
    if (fit) widget.source = fit;
    else delete widget.source;
  }
  const link = flushLink(section, widget, shown);
  if (link) setBase(widget, { link });
  section.widgets = [...(section.widgets || []), widget];
  write(store, file, list);
  return widget;
}

/** A copy of widget `j` of section `at` (new id), right after it in order, offset from it. */
export function duplicateWidget(store, file, at, j) {
  const id = listOf(store, file)[at]?.widgets?.[j]?.id;
  if (!id) return;
  const [copyId] = duplicateWidgets(store, file, at, [id]);
  return listOf(store, file)[at].widgets.find((widget) => widget.id === copyId);
}

/** Widget `from` of section `at` moved to index `to` in its order (its paint order among widgets of the same layer). */
export function moveWidget(store, file, at, from, to) {
  const list = listOf(store, file);
  const widgets = list[at].widgets;
  if (to < 0 || to >= widgets.length || from === to) return false;
  widgets.splice(to, 0, ...widgets.splice(from, 1));
  return write(store, file, list);
}

/**
 * Widget `from` of section `at` moved to index `to` of section `toAt` (one undo step). In its own
 * section: moveWidget. To another: it goes below that section's widgets, following the one it lands flush
 * under (else free); links to it or from it (they were its old section's) go.
 */
export function moveWidgetTo(store, file, at, from, toAt, to) {
  if (toAt === at)
    return moveWidget(
      store,
      file,
      at,
      from,
      Math.min(to, listOf(store, file)[at].widgets.length - 1),
    );
  const list = listOf(store, file);
  const source = list[at];
  const target = list[toAt];
  if (!source?.widgets?.[from] || !target) return false;
  const [widget] = source.widgets.splice(from, 1);
  for (const o of source.widgets) {
    if (baseOf(o).link?.to === widget.id) setBase(o, { link: undefined });
    if (phoneOf(o)?.link?.to === widget.id) setPhone(o, { link: undefined });
  }
  setBase(widget, { row: below(target), link: undefined });
  if (phoneOf(widget)) setPhone(widget, { link: undefined });
  const flush = flushLink(target, widget);
  if (flush) setBase(widget, { link: flush });
  target.widgets = target.widgets || [];
  target.widgets.splice(Math.max(0, Math.min(to, target.widgets.length)), 0, widget);
  return write(store, file, list);
}

/** Widget `j` of section `at` removed (the widgets that followed it are free from then on). */
export function removeWidget(store, file, at, j) {
  const list = listOf(store, file);
  const [gone] = list[at].widgets.splice(j, 1);
  for (const widget of list[at].widgets) {
    if (baseOf(widget).link?.to === gone?.id) setBase(widget, { link: undefined });
    if (phoneOf(widget)?.link?.to === gone?.id) setPhone(widget, { link: undefined });
  }
  return writeDropMain(store, file, list, [gone?.id]);
}

/**
 * The sections written; a [param] page's main widget among `gone` (removed) is its main widget no
 * more (no pages are built until another is picked: the page head says so). One undo step.
 */
function writeDropMain(store, file, list, gone) {
  const main = store.get(file, '/main');
  if (!gone.includes(main)) return write(store, file, list);
  let done = false;
  store.batch(
    () => {
      done = write(store, file, list);
      store.remove(file, '/main', { source: 'panel', structure: true });
    },
    { source: 'panel' },
  );
  return done;
}

/**
 * The rows the page shows (src/render/layout/flow.js) stored: flow { id: area } where the
 * section's other widgets are now (their row and rows; `phone`: their phone areas). Widgets that grew or shrank (content, an aspect at this width) and the
 * widgets they pushed are stored as they are seen.
 */

/** The section's widgets as they sit now (`flow` and optional `override` for a just-placed one). */
function areasOf(section, flow = {}, phone = false, override = {}) {
  return (section.widgets || []).map((widget) => {
    const a =
      override[widget.id] ||
      flow[widget.id] ||
      (phone ? phoneAreaOf(widget, section.widgets) : placeOf(baseOf(widget)));
    const p = placeOf(a, phone ? MCOLS : COLS);
    return {
      id: widget.id,
      ...p,
      layer: Number.isInteger(widget.layer) ? widget.layer : 0,
      link: linkOf(widget, phone, section.widgets),
    };
  });
}

function setWidgetLink(widget, phone, next) {
  if (phone) setPhone(widget, { link: next || undefined });
  else setBase(widget, { link: next || undefined });
}

/**
 * After a place, phone place or move: write a gap-0 follow when this widget sits flush under
 * another, keep a gapped follow (update its gap), or drop a gap-0 follow that is no longer
 * flush. When its bottom row changed, a free widget now flush under it is linked too.
 * `movedIds` (a group move): do not auto-link within the group; in-group links only have their
 * gap updated, as before.
 */
function applyAutoFollow(section, widget, pos, { phone = false, flow = {}, prevLink, prevBottom, movedIds = [] } = {}) {
  const group = new Set(movedIds);
  const areas = areasOf(section, flow, phone, { [widget.id]: pos });
  const inGroup = prevLink && group.has(prevLink.to);
  let next;
  if (inGroup) {
    const lead = areas.find((a) => a.id === prevLink.to);
    next = lead ? { to: prevLink.to, gap: pos.row - (lead.row + lead.rows) } : null;
  } else {
    const outside = group.size ? areas.filter((a) => a.id === widget.id || !group.has(a.id)) : areas;
    next = autoFollowLink(prevLink, widget.id, pos, outside, section.widgets, phone);
  }
  setWidgetLink(widget, phone, next);
  const after = areasOf(section, flow, phone, { [widget.id]: { ...pos, link: next } });
  for (const { id, link } of autoFollowUnder(
    widget.id,
    pos,
    prevBottom,
    after,
    section.widgets,
    phone,
    movedIds,
  )) {
    const w = section.widgets.find((x) => x.id === id);
    if (w) setWidgetLink(w, phone, link);
  }
}

function storeFlow(section, j, flow = {}, phone = false) {
  section.widgets.forEach((widget, k) => {
    const a = k !== j && flow[widget.id];
    if (!a) return;
    // on the phone only a widget's own phone area (one without shows its desktop area halved)
    if (phone) {
      if (hasPhoneArea(phoneOf(widget))) setPhone(widget, { row: a.row, rows: a.rows });
    } else setBase(widget, { row: a.row, rows: a.rows });
  });
}

/**
 * Widget `j` of section `at` placed at `pos` (the section grows to fit it): one undo step (a
 * drag); key: typing in a number field coalesces (see writeSection). flow: where the other
 * widgets are now (storeFlow).
 */
export function placeWidget(store, file, at, j, pos, key, { flow, rows = 0, size } = {}) {
  const section = listOf(store, file)[at];
  storeFlow(section, j, flow);
  const widget = section.widgets[j];
  const prevLink = linkOf(widget);
  const from = flow?.[widget.id] || placeOf(baseOf(widget));
  const prevBottom = from.row + from.rows;
  // its height dragged: a Rows widget (first: an area keeps its rows only on Rows / Aspect)
  if (size === 'rows') widget.size = 'rows';
  const p = placeOf(pos);
  setBase(widget, p);
  applyAutoFollow(section, widget, p, { flow, prevLink, prevBottom });
  grow(section, Math.max(rows, rowsOf(section)));
  return writeSection(store, file, at, section, key);
}

/**
 * Widget `j` of section `at` follows widget `to` (its id, in the same section) with `gap` cells
 * between them, on the desktop grid or the phone grid (`phone`); to null: it is free again.
 * Refused (null) when `to` isn't in the section or the link makes a loop; false when nothing
 * changed. One undo step.
 * On the phone, a widget without a phone area of its own gets one (its desktop area halved,
 * where it shows now), so its phone link is its own.
 */
export function linkWidget(store, file, at, j, to, gap = 0, { phone = false, row } = {}) {
  const section = listOf(store, file)[at];
  const widget = section.widgets[j];
  if (!widget) return null;
  if (to !== null) {
    if (to === widget.id || !section.widgets.some((x) => x.id === to)) return null;
    if (!Number.isInteger(gap)) return null;
  }
  const next = to === null ? undefined : { to, gap };
  // unlinked: it stays on the row it shows (`row`), not the one stored with its old leader's
  // stored rows (an auto leader's content may span more)
  const stay = !next && Number.isInteger(row) && row > 0 ? { row } : {};
  if (phone) {
    ownPhoneLayout(section, file);
    if (!hasPhoneArea(phoneOf(widget))) setPhone(widget, phoneAreaOf(widget, section.widgets));
    setPhone(widget, { link: next, ...stay });
  } else setBase(widget, { link: next, ...stay });
  if (next && makesLoop(section.widgets, widget.id, to, phone)) return null;
  return writeSection(store, file, at, section);
}

/** Widget `j` of section `at` one layer up (dir 1) or down (-1). */
export function layerWidget(store, file, at, j, dir) {
  const section = listOf(store, file)[at];
  const widget = section.widgets[j];
  const layerOf = (widget) => (Number.isInteger(widget?.layer) ? widget.layer : 0);
  // 'front' / 'back': over / under every other widget of its section; a number: a step
  const others = section.widgets.filter((w) => w !== widget).map(layerOf);
  const layer =
    dir === 'front'
      ? Math.max(layerOf(widget), others.length ? Math.max(...others) + 1 : 0)
      : dir === 'back'
        ? Math.min(layerOf(widget), others.length ? Math.min(...others) - 1 : 0)
        : layerOf(widget) + dir;
  if (layer) widget.layer = layer;
  else delete widget.layer;
  return writeSection(store, file, at, section);
}

/**
 * Widget `j` of section `at` changed by `patch` (size, aspect, scale; `rows` goes to its base
 * layout; a key set to undefined is removed): one undo step; key: see writeSection.
 * A size that stores rows (aspect, rows) keeps `rows` (the rows it shows); auto drops them.
 */
export function setWidget(store, file, at, j, patch, key) {
  const section = listOf(store, file)[at];
  const widget = section.widgets[j];
  const { rows, ...rest } = patch;
  for (const [k, v] of Object.entries(rest)) {
    if (v === undefined) delete widget[k];
    else widget[k] = v;
  }
  if (storesRows(widget) && rows !== undefined) setBase(widget, { rows });
  if (storesRows(widget) && baseOf(widget).rows === undefined) setBase(widget, { rows: 1 });
  if (!storesRows(widget)) {
    setBase(widget, {});
    if (phoneOf(widget)) setPhone(widget, {});
  }
  return writeSection(store, file, at, section, key);
}

/**
 * Widget `j` of section `at` placed at `area` on the phone grid (60 columns): its own phone area
 * from then on (the first time, its desktop link comes along as its phone link, the gap
 * halved). A linked widget's gap follows where it was put. One undo step; key: see writeSection.
 */
export function placePhone(store, file, at, j, area, { key, flow, rows = 0 } = {}) {
  const section = listOf(store, file)[at];
  ownPhoneLayout(section, file);
  storeFlow(section, j, flow, true);
  const widget = section.widgets[j];
  const prevLink = linkOf(widget, true, section.widgets);
  const from = flow?.[widget.id] || phoneAreaOf(widget, section.widgets);
  const prevBottom = from.row + from.rows;
  const p = placeOf(area, MCOLS);
  setPhone(widget, p);
  applyAutoFollow(section, widget, p, { phone: true, flow, prevLink, prevBottom });
  grow(section, Math.max(rows, phoneRowsOf(section)), true, file);
  return writeSection(store, file, at, section, key);
}

/**
 * Section `at` back to its default phone layout (stacked: grid.js phoneStack): its widgets'
 * phone areas and phone links removed.
 */
export function resetPhone(store, file, at) {
  const section = listOf(store, file)[at];
  if (!section.widgets.some((widget) => widget.layout?.phone !== undefined)) return false;
  for (const widget of section.widgets) setPhone(widget, null);
  return writeSection(store, file, at, section);
}

// ---- several widgets of one section at once (multi-select, multi-select.js): each one
// write of the section, so one undo step and one change

/** The indexes of `ids` in section `at`'s widgets (their order), [] when it has none of them. */
const indexesOf = (section, ids) =>
  (section?.widgets || []).flatMap((widget, j) => (ids.includes(widget.id) ? [j] : []));

/**
 * Widgets `ids` of section `at` moved by `dc` columns and `dr` rows (already clamped:
 * multi-select.js clampDelta), on the desktop grid or the phone's (`phone`). A moved widget
 * that follows one outside the group keeps following it (its gap changes); flow: where the
 * section's other widgets are now (storeFlow); rows: the rows its content needs now.
 */
export function moveWidgets(
  store,
  file,
  at,
  ids,
  dc,
  dr,
  { phone = false, flow = {}, rows = 0 } = {},
) {
  const section = listOf(store, file)[at];
  const js = indexesOf(section, ids);
  if (!js.length || (!dc && !dr)) return false;
  if (phone) ownPhoneLayout(section, file);
  // the others where they show now (not the moved ones: they get their new areas)
  section.widgets.forEach((widget) => {
    const a = !ids.includes(widget.id) && flow[widget.id];
    if (!a) return;
    if (phone) {
      if (hasPhoneArea(phoneOf(widget))) setPhone(widget, { row: a.row, rows: a.rows });
    } else setBase(widget, { row: a.row, rows: a.rows });
  });
  for (const j of js) {
    const widget = section.widgets[j];
    const from = flow[widget.id] || (phone ? phoneAreaOf(widget) : placeOf(baseOf(widget)));
    const p = { col: from.col + dc, span: from.span, row: from.row + dr, rows: from.rows };
    const prevLink = linkOf(widget, phone, section.widgets);
    const prevBottom = from.row + from.rows;
    if (phone) setPhone(widget, placeOf(p, MCOLS));
    else setBase(widget, placeOf(p));
    applyAutoFollow(section, widget, placeOf(p, phone ? MCOLS : COLS), {
      phone,
      flow,
      prevLink,
      prevBottom,
      movedIds: ids,
    });
  }
  if (phone) grow(section, Math.max(rows, phoneRowsOf(section)), true, file);
  else grow(section, Math.max(rows, rowsOf(section)));
  return writeSection(store, file, at, section);
}

/** Widgets `ids` of section `at` removed (the widgets that followed them are free). */
export function removeWidgets(store, file, at, ids) {
  const list = listOf(store, file);
  const section = list[at];
  if (!indexesOf(section, ids).length) return false;
  section.widgets = section.widgets.filter((widget) => !ids.includes(widget.id));
  for (const widget of section.widgets) {
    if (ids.includes(baseOf(widget).link?.to)) setBase(widget, { link: undefined });
    if (ids.includes(phoneOf(widget)?.link?.to)) setPhone(widget, { link: undefined });
  }
  return writeDropMain(store, file, list, ids);
}

/**
 * Copies of widgets `ids` of section `at` (new ids, offset from the originals by
 * DUP_SHIFT cells right and down, or left when a copy would pass the last column; `shown` /
 * `shownPhone`: each original's row as the preview shows it, an auto widget's or a
 * follower's). The group keeps its shape. A follow whose leader is also in the group is
 * kept, pointing at the leader's copy, same gap (desktop and phone); a follow of a widget
 * outside the group is dropped. No re-layout and no auto-follow: other widgets stay where
 * they are. The copies' ids, in the same order as `ids` that were found.
 */
export function duplicateWidgets(store, file, at, ids, { shown, shownPhone } = {}) {
  const list = listOf(store, file);
  const section = list[at];
  const js = indexesOf(section, ids);
  if (!js.length) return [];
  const taken = idsOf(list);
  const areaOf = (widget, phone = false) => {
    const pos = phone ? phoneOf(widget) : baseOf(widget);
    const p = placeOf(pos, phone ? MCOLS : COLS);
    return {
      col: p.col,
      span: p.span,
      row: shownRow(widget.id, p.row, phone ? shownPhone : shown),
    };
  };
  const originals = js.map((j) => section.widgets[j]);
  const dx = shiftCol(
    originals.map((widget) => areaOf(widget)),
    COLS,
  );
  const phoneOnes = originals.filter((widget) => hasPhoneArea(phoneOf(widget)));
  const phoneDx = phoneOnes.length
    ? shiftCol(
        phoneOnes.map((widget) => areaOf(widget, true)),
        MCOLS,
      )
    : 0;
  // new ids first, so a follower processed before its leader can still point at the copy
  const made = js.map((j) => {
    const src = section.widgets[j];
    return { j, src, copy: copyOf(src, 'wdg', taken) };
  });
  const idMap = new Map(made.map(({ src, copy }) => [src.id, copy.id]));
  const remapLink = (link) => {
    const to = link?.to && idMap.get(link.to);
    return to ? { to, gap: Number.isInteger(link.gap) ? link.gap : 0 } : undefined;
  };
  const copies = [];
  for (const { j, src, copy } of made.slice().reverse()) {
    const a = areaOf(src);
    // in-group follows are kept on the copies; a follow of someone outside is dropped
    setBase(copy, { col: a.col + dx, row: a.row + DUP_SHIFT, link: remapLink(linkOf(src)) });
    if (hasPhoneArea(phoneOf(copy))) {
      const m = areaOf(src, true);
      setPhone(copy, {
        col: m.col + phoneDx,
        row: m.row + DUP_SHIFT,
        link: remapLink(phoneOf(src)?.link),
      });
    } else if (phoneOf(copy)) setPhone(copy, { link: remapLink(phoneOf(src)?.link) });
    section.widgets.splice(j + 1, 0, copy);
    copies.unshift(copy.id);
  }
  write(store, file, list);
  return copies;
}

/** Widgets `ids` of section `at` shown (true) or hidden (false; config.enabled false). */
export function showWidgets(store, file, at, ids, show) {
  const section = listOf(store, file)[at];
  const js = indexesOf(section, ids);
  if (!js.length) return false;
  for (const j of js) {
    const widget = section.widgets[j];
    const config = { ...widget.config, enabled: show ? undefined : false };
    if (config.enabled === undefined) delete config.enabled;
    if (Object.keys(config).length) widget.config = config;
    else delete widget.config;
  }
  // a template item has no data-widget / data-sec for layout-sync: write the section
  // list (structure) so the preview renders the hidden widgets in place
  if (templateIdOf(file)) {
    const list = listOf(store, file);
    list[at] = section;
    return write(store, file, list);
  }
  return writeSection(store, file, at, section);
}

/** Widgets `ids` of section `at` one layer up (dir 1) or down (-1), each. */
export function layerWidgets(store, file, at, ids, dir) {
  const section = listOf(store, file)[at];
  const js = indexesOf(section, ids);
  if (!js.length) return false;
  for (const j of js) {
    const widget = section.widgets[j];
    const layer = (Number.isInteger(widget.layer) ? widget.layer : 0) + dir;
    if (layer) widget.layer = layer;
    else delete widget.layer;
  }
  return writeSection(store, file, at, section);
}

/**
 * A List switched to Custom (its own items, config.items): its source goes with it, one undo
 * step. A source left on it showed nothing and failed the save when it wasn't one (F79).
 */
export function setListCustom(store, file, base) {
  store.batch(
    () => {
      store.set(file, `${base}/config/custom`, true, {
        key: `config:${file}${base}/config/custom`,
        structure: true,
      });
      if (store.get(file, `${base}/source`) !== undefined)
        store.set(file, `${base}/source`, undefined, { structure: true });
    },
    { source: 'panel' },
  );
}
