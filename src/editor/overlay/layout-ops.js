import { DEFAULTS } from '../../render/theme/defaults.js';
import { tidyBackground } from '../../render/layout/background.js';
import { DIVIDER_DEFAULTS, DIVIDER_SHAPES, dividerOf } from '../../render/layout/divider.js';
import {
  showOnOf,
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
  settledAreas,
  storesRows,
} from '../../render/layout/index.js';
import { resolveRows } from '../../render/layout/flow.js';
import { lowestShown } from './lowest-shown.js';
import { idsOf, newId } from '../../render/layout/ids.js';
import { fitSource, pageSourceOf } from '../../render/layout/source.js';
import { WIDGET_TYPES } from '../../widgets/index.js';
import {
  contentFromFiles,
  hasParam,
  isFromRef,
  pageIdOf,
  paramsOf,
  syncedFile,
  templateIdOf,
} from '../../render/content/files.js';
import { fromHost, itemEdit, mergeFromSection } from '../lib/item-section.js';

const pageList = (store, file) => {
  const list = store.get(file, '/sections');
  return Array.isArray(list) ? structuredClone(list) : [];
};
const listOf = (store, file) =>
  pageList(store, file).map((s, at) => {
    const host = fromHost(store, file, at);
    return host ? structuredClone(mergeFromSection(s, host.section)) : s;
  });
const write = (store, file, list, structure = true) => {
  const page = pageList(store, file);
  const next = list.map((s, at) => {
    const orig = page[at];
    if (!isFromRef(orig) || itemEdit().editFrom !== orig.from?.property) return s;
    const host = fromHost(store, file, at);
    if (!host) return orig;
    const own = { ...s };
    delete own.from;
    store.set(host.file, host.ptr, { ...own, id: host.section?.id || own.id }, { source: 'panel', structure });
    return orig;
  });
  if (list.length !== page.length || list.some((s, at) => s !== next[at] && !isFromRef(page[at])))
    return store.set(file, '/sections', next, { source: 'panel', structure });
  if (next.some((s, at) => s !== page[at]))
    return store.set(file, '/sections', next, { source: 'panel', structure });
  return true;
};

export const DUP_SHIFT = 2;

export function shiftCol(areas, cols, shift = DUP_SHIFT) {
  const list = Array.isArray(areas) && areas.length ? areas : [{ col: 1, span: 1 }];
  const overflow = list.some((a) => a.col + shift + a.span - 1 > cols);
  let dx = overflow ? -shift : shift;
  const left = Math.min(...list.map((a) => a.col));
  if (left + dx < 1) dx = 1 - left;
  return dx;
}

function shownRow(id, stored, shown) {
  const s = shown?.[id];
  return Number.isInteger(s?.row) && s.row >= 1 ? s.row : stored;
}

function ownPhoneLayout(section, file) {
  if (templateIdOf(file)) {
    for (const widget of section.widgets || []) {
      if (!widget?.id || showOnOf(widget) === 'desktop' || hasPhoneArea(phoneOf(widget))) continue;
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

/**
 * A widget that follows another stores its link and gap, never a row: its row is its
 * leader's bottom plus the gap, so a `row` it holds (an old file's) is dropped, on the desktop
 * and on the phone.
 */
function dropFollowerRows(section) {
  for (const widget of section.widgets || []) {
    if (linkOf(widget) && baseOf(widget).row !== undefined) setBase(widget, { row: undefined });
    if (phoneOf(widget)?.row !== undefined && linkOf(widget, true))
      setPhone(widget, { row: undefined });
  }
  return section;
}

/**
 * Take the widgets in `ids` off their leaders, each keeping the row it sits at now (the row the
 * preview shows, else the section's settled row, before the leader goes): what a follower
 * needs once it follows no one.
 */
function freeFollowersOf(section, ids, { shown, shownPhone } = {}) {
  const desk = settledAreas(section.widgets, false, true, section.flow);
  const phone = settledAreas(section.widgets, true);
  for (const widget of section.widgets || []) {
    if (ids.includes(baseOf(widget).link?.to))
      setBase(widget, {
        link: undefined,
        row: shownRow(widget.id, desk.get(widget.id)?.row, shown),
      });
    if (ids.includes(phoneOf(widget)?.link?.to))
      setPhone(widget, {
        link: undefined,
        ...(hasPhoneArea(phoneOf(widget)) && {
          row: shownRow(widget.id, phone.get(widget.id)?.row, shownPhone),
        }),
      });
  }
}

const writeSection = (store, file, at, section, key) => {
  for (const widget of section.widgets || []) fitRows(widget);
  dropFollowerRows(section);
  const host = fromHost(store, file, at);
  if (host) {
    const own = { ...section };
    delete own.from;
    return store.set(host.file, host.ptr, { ...own, id: host.section?.id || own.id }, { source: 'panel', key });
  }
  return store.set(file, `/sections/${at}`, section, { source: 'panel', key });
};

function copyOf(item, kind, taken) {
  const copy = structuredClone(item);
  copy.id = newId(kind, taken);
  const ids = {};
  for (const widget of copy.widgets || []) widget.id = ids[widget.id] = newId('wdg', taken);
  for (const widget of copy.widgets || [])
    for (const k of ['base', 'phone']) {
      const link = widget.layout?.[k]?.link;
      if (link?.to) link.to = ids[link.to] ?? link.to;
    }
  return copy;
}

export const NEW_ROWS = 6;
const NEW_SPAN = 40;
function addedWidget(type, taken, pos = {}) {
  const widget = newWidget(type, taken, pos);
  const own = WIDGET_TYPES[type]?.added || {};
  const span = own.span === 'all' ? COLS : Math.min(own.span || NEW_SPAN, COLS);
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

export function addSection(store, file, type, at) {
  const list = listOf(store, file);
  const taken = idsOf(list);
  const widgets = type ? [addedWidget(type, taken)] : [];
  list.splice(at ?? list.length, 0, newSection(taken, widgets));
  return write(store, file, list);
}

export function duplicateSection(store, file, at) {
  const list = listOf(store, file);
  if (list[at]?.synced || isFromRef(list[at])) return false;
  list.splice(at + 1, 0, copyOf(list[at], 'sec', idsOf(list)));
  return write(store, file, list);
}

export function syncedDocOf(store, file, at, name) {
  const { enabled: _off, ...section } = structuredClone(listOf(store, file)[at] ?? {}); // eslint-disable-line no-unused-vars
  return { kind: 'synced', name: String(name).trim(), sections: [section] };
}

export function makeSynced(store, file, at, id) {
  const list = listOf(store, file);
  const s = list[at];
  if (!s || s.synced || isFromRef(s)) return false;
  list[at] = { id: s.id, synced: id, ...(s.enabled === false ? { enabled: false } : {}) };
  return write(store, file, list);
}

export function syncedCopyOf(doc) {
  const { version: _v, ...rest } = structuredClone(doc ?? {}); // eslint-disable-line no-unused-vars
  const section = rest.sections?.[0];
  return {
    ...rest,
    name: `${rest.name || 'Synced section'} copy`,
    sections: section ? [copyOf(section, 'sec', idsOf([section]))] : [],
  };
}

export function addSyncedSection(store, file, id, at) {
  const list = listOf(store, file);
  list.splice(at ?? list.length, 0, { id: newId('sec', idsOf(list)), synced: id });
  return write(store, file, list);
}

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

export function moveSection(store, file, from, to) {
  const list = listOf(store, file);
  if (to < 0 || to >= list.length || from === to) return false;
  list.splice(to, 0, ...list.splice(from, 1));
  return write(store, file, list);
}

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

const areaHits = (a, b) =>
  a.row < b.row + b.rows && b.row < a.row + a.rows && a.col < b.col + b.span && b.col < a.col + a.span;

function fillMissingRows(section) {
  const widgets = section.widgets || [];
  const placed = [];
  const pending = [];
  for (const widget of widgets) {
    if (!widget?.id) continue;
    if (linkOf(widget) || Number.isInteger(baseOf(widget).row)) {
      const area = settledAreas(widgets).get(widget.id) ?? placeOf(baseOf(widget));
      placed.push(area);
    } else pending.push(widget);
  }
  for (const widget of pending) {
    const p = placeOf(baseOf(widget));
    let row = 1;
    while (placed.some((other) => areaHits({ ...p, row }, other))) row++;
    setBase(widget, { row });
    placed.push({ ...p, row });
  }
}

export function setSection(store, file, at, patch, key) {
  const prev = listOf(store, file)[at];
  const next = { ...prev, ...patch };
  for (const k of Object.keys(patch))
    if (patch[k] === undefined || patch[k] === DEFAULTS.section[k]) delete next[k];
  if (prev?.flow === 'stacked' && next.flow !== 'stacked') fillMissingRows(next);
  return writeSection(store, file, at, tidyPhone(next), key);
}

export function setSectionBackground(store, file, at, patch, key) {
  const host = fromHost(store, file, at);
  const was = host
    ? store.get(host.file, `${host.ptr}/background`)
    : store.get(file, `/sections/${at}/background`);
  const next = { ...(was && typeof was === 'object' ? was : {}), ...patch };
  for (const k of Object.keys(next)) if (next[k] === undefined) delete next[k];
  const s = { background: next };
  tidyBackground(s);
  const markup = (b) => JSON.stringify([b?.image ?? null, b?.size ?? null]);
  return store.set(host ? host.file : file, host ? `${host.ptr}/background` : `/sections/${at}/background`, s.background, {
    source: 'panel',
    key,
    structure: markup(was) !== markup(s.background),
  });
}

function dividerTarget(store, file, at) {
  const host = fromHost(store, file, at);
  return host
    ? { file: host.file, base: host.ptr, section: host.section }
    : { file, base: `/sections/${at}`, section: store.get(file, `/sections/${at}`) };
}

function phoneWithoutDivider(section) {
  const phone = section?.phone;
  if (!phone || typeof phone !== 'object' || phone.divider === undefined) return phone;
  const next = { ...phone };
  delete next.divider;
  return Object.keys(next).length ? next : undefined;
}

export function setSectionDivider(store, file, at, patch, key) {
  const target = dividerTarget(store, file, at);
  const was = store.get(target.file, `${target.base}/divider`);
  const next = { ...(was && typeof was === 'object' ? was : {}), ...patch };
  for (const k of Object.keys(next)) if (next[k] === undefined) delete next[k];
  if (!DIVIDER_SHAPES.includes(next.shape)) {
    const phone = phoneWithoutDivider(target.section);
    const dropPhone = target.section?.phone?.divider !== undefined;
    const clear = () => {
      store.set(target.file, `${target.base}/divider`, undefined, { source: 'panel', key });
      if (dropPhone) store.set(target.file, `${target.base}/phone`, phone, { source: 'panel', key });
    };
    if (dropPhone) store.batch(clear, { source: 'panel' });
    else clear();
    return true;
  }
  if (next.shape === 'corners') delete next.repeats;
  for (const [k, v] of Object.entries(DIVIDER_DEFAULTS)) if (next[k] === v) delete next[k];
  return store.set(target.file, `${target.base}/divider`, next, { source: 'panel', key });
}

export function setPhoneDividerHeight(store, file, at, height, key) {
  const target = dividerTarget(store, file, at);
  if (!dividerOf(target.section) && height !== undefined) return false;
  const phone = {
    ...(target.section?.phone && typeof target.section.phone === 'object' ? target.section.phone : {}),
  };
  if (height === undefined) {
    if (phone.divider === undefined) return false;
    delete phone.divider;
  } else {
    const n = Math.round(Number(height));
    if (!Number.isFinite(n)) return false;
    phone.divider = { height: Math.max(1, n) };
  }
  return store.set(
    target.file,
    `${target.base}/phone`,
    Object.keys(phone).length ? phone : undefined,
    { source: 'panel', key },
  );
}

export function toggleSection(store, file, at) {
  const off = listOf(store, file)[at]?.enabled === false;
  return setSection(store, file, at, { enabled: off ? undefined : false });
}

function tidyPhone(s) {
  if (!s.phone || typeof s.phone !== 'object') return s;
  const m = { ...s.phone };
  if (phoneHeightOf(s) !== 'custom') delete m.rows;
  if (Object.keys(m).length) s.phone = m;
  else delete s.phone;
  return s;
}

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

function grow(section, content, phone = false, file = '') {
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

const GUESS = 8;
function shownAreas(section, shown = {}) {
  const widgets = section.widgets || [];
  const measured = (widget) => {
    const s = shown[widget.id];
    return Number.isInteger(s?.row) && Number.isInteger(s?.rows) && s.rows > 0 ? s : null;
  };
  // where each sits: as the preview measured it, else its stored place; a follower is under its
  // leader (it has no row of its own), an Auto widget at the rows guessed for it
  const items = widgets.map((widget) => {
    const s = measured(widget);
    const p = placeOf(baseOf(widget));
    return {
      id: widget.id,
      ...p,
      row: s ? s.row : p.row,
      rows: s ? s.rows : (baseOf(widget).rows ?? GUESS),
      link: linkOf(widget),
    };
  });
  const { at } = resolveRows(items, 1);
  return widgets.map((widget, i) => ({
    id: widget.id,
    col: items[i].col,
    span: items[i].span,
    row: measured(widget) ? items[i].row : at[widget.id].row,
    rows: items[i].rows,
    layer: Number.isInteger(widget.layer) ? widget.layer : 0,
  }));
}
const below = (section, shown = {}) =>
  Math.max(0, ...shownAreas(section, shown).map((a) => a.row + a.rows - 1)) + 1;

const idsIn = (widgets) => (widgets || []).flatMap((w) => (w?.id ? [w.id] : []));

export const ownPhoneLayoutOf = (section) =>
  (section?.widgets || []).some((w) => {
    const m = phoneOf(w);
    return m === null || hasPhoneArea(m) || !!m?.link;
  });

function lowestPhone(section) {
  const phone = settledAreas(section.widgets, true);
  let best = null;
  let low = 0;
  for (const id of idsIn(section.widgets)) {
    const a = phone.get(id);
    if (a && a.row + a.rows >= low) {
      best = id;
      low = a.row + a.rows;
    }
  }
  return best;
}

/**
 * Place `widget`, added at the end of `section`'s list, below the lowest widget as shown:
 * on desktop under the lowest desktop widget, and, when the section has a phone layout of its
 * own, on phones under the lowest phone widget. Otherwise phones stack in reading order, so the
 * end of the list is last there too.
 */
function placeAtEnd(section, widget, { shown = {}, shownPhone = {} } = {}) {
  const ids = idsIn(section.widgets);
  const areas = shownAreas(section, shown);
  const deskBottom = Math.max(0, ...areas.map((a) => a.row + a.rows - 1));
  const deskFallback =
    areas.filter((a) => a.row + a.rows - 1 === deskBottom).at(-1)?.id ?? ids.at(-1) ?? null;
  const to = lowestShown(ids, shown, deskFallback);
  if (to) setBase(widget, { link: { to, gap: 0 }, row: undefined });
  if (!ownPhoneLayoutOf(section)) return;
  const phoneTo = lowestShown(ids, shownPhone, lowestPhone(section));
  if (phoneTo)
    setPhone(widget, {
      ...halfArea(baseOf(widget)),
      row: undefined,
      link: { to: phoneTo, gap: 0 },
    });
}

export function addWidget(store, file, at, type, { shown, shownPhone } = {}) {
  const list = listOf(store, file);
  const section = list[at];
  const first = !section.widgets?.length;
  const stacked = section.flow === 'stacked';
  const widget = addedWidget(type, idsOf(list), {
    col: 1,
    row: stacked ? 1 : first ? 1 : below(section, shown),
  });
  const content = contentFromFiles(store.current);
  const lang = String(content.site?.lang || '')
    .toLowerCase()
    .split('-')[0];
  Object.assign(widget, structuredClone(WIDGET_TYPES[type]?.added?.lang?.[lang] || {}));
  if (
    WIDGET_TYPES[type]?.list ||
    (widget.source?.mode !== 'url' && !Array.isArray(content.sources?.[widget.source?.from]))
  )
    delete widget.source;
  if (widget.source) {
    const id = pageIdOf(file, store.current) || '';
    const fit = fitSource(widget.source, {
      params: hasParam(id) ? paramsOf(id) : [],
      content,
      to: pageSourceOf(content, id),
    });
    if (fit) widget.source = fit;
    else delete widget.source;
  }
  if (stacked) setBase(widget, { row: undefined });
  else if (!first) placeAtEnd(section, widget, { shown, shownPhone });

  section.widgets = [...(section.widgets || []), widget];
  write(store, file, list);
  return widget;
}

export function moveWidget(store, file, at, from, to) {
  const list = listOf(store, file);
  const widgets = list[at].widgets;
  if (to < 0 || to >= widgets.length || from === to) return false;
  widgets.splice(to, 0, ...widgets.splice(from, 1));
  return write(store, file, list);
}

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

function areasOf(section, places = {}, phone = false, override = {}) {
  const settled = settledAreas(section.widgets, phone, true, phone ? undefined : section.flow);
  return (section.widgets || []).map((widget) => {
    const a =
      override[widget.id] ||
      places[widget.id] ||
      settled.get(widget.id) ||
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

function applyAutoFollow(
  section,
  widget,
  pos,
  { phone = false, places = {}, prevLink, prevBottom, movedIds = [] } = {},
) {
  const group = new Set(movedIds);
  const areas = areasOf(section, places, phone, { [widget.id]: pos });
  const inGroup = prevLink && group.has(prevLink.to);
  let next;
  if (inGroup) {
    // it and its leader move by the same rows: the gap between them stays
    next = prevLink;
  } else {
    const outside = group.size
      ? areas.filter((a) => a.id === widget.id || !group.has(a.id))
      : areas;
    next = autoFollowLink(prevLink, widget.id, pos, outside, section.widgets, phone);
  }
  setWidgetLink(widget, phone, next);
  const after = areasOf(section, places, phone, { [widget.id]: { ...pos, link: next } });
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

function storePlaces(section, j, places = {}, phone = false) {
  section.widgets.forEach((widget, k) => {
    const a = k !== j && places[widget.id];
    if (!a) return;
    if (phone) {
      if (hasPhoneArea(phoneOf(widget))) setPhone(widget, { row: a.row, rows: a.rows });
    } else setBase(widget, { row: a.row, rows: a.rows });
  });
}

export function placeWidget(store, file, at, j, pos, key, { places, rows = 0, size } = {}) {
  const section = listOf(store, file)[at];
  storePlaces(section, j, places);
  const widget = section.widgets[j];
  const prevLink = linkOf(widget);
  const from = places?.[widget.id] || settledAreas(section.widgets, false, true, section.flow).get(widget.id);
  const prevBottom = from.row + from.rows;
  if (size === 'rows') widget.size = 'rows';
  const p = placeOf(pos);
  setBase(widget, p);
  applyAutoFollow(section, widget, p, { places, prevLink, prevBottom });
  grow(section, Math.max(rows, rowsOf(section)));
  return writeSection(store, file, at, section, key);
}

export function placeAt(
  store,
  file,
  at,
  j,
  { col, row, span: width } = {},
  { phone = false, places = {}, rows = 0, key } = {},
) {
  const list = listOf(store, file);
  const section = list[at];
  const widget = section?.widgets?.[j];
  if (!widget) return false;
  const cols = phone ? MCOLS : COLS;
  if (phone) {
    ownPhoneLayout(section, file);
    if (!hasPhoneArea(phoneOf(widget))) setPhone(widget, phoneAreaOf(widget, section.widgets));
  }
  const now =
    places[widget.id] ||
    settledAreas(section.widgets, phone, true, phone ? undefined : section.flow).get(widget.id) ||
    (phone ? phoneAreaOf(widget, section.widgets) : placeOf(baseOf(widget)));
  const span = Number.isFinite(width)
    ? Math.min(Math.max(1, Math.round(width)), cols)
    : Math.min(now.span, cols);
  const nextCol = Math.min(
    Number.isFinite(col) ? Math.max(1, Math.round(col)) : now.col,
    cols - span + 1,
  );
  const typedRow = Number.isFinite(row);
  const nextRow = typedRow ? Math.max(1, Math.round(row)) : now.row;
  const linked = !!linkOf(widget, phone, section.widgets);
  const pos = { col: nextCol, span, row: nextRow, rows: now.rows };
  if (linked && typedRow) {
    storePlaces(section, j, places, phone);
    if (phone) setPhone(widget, { ...placeOf(pos, MCOLS), link: undefined });
    else setBase(widget, { ...placeOf(pos), link: undefined });
    if (phone) grow(section, Math.max(rows, phoneRowsOf(section)), true, file);
    else grow(section, Math.max(rows, rowsOf(section)));
    return writeSection(store, file, at, section, key);
  }
  if (linked) {
    // only the column: it stays under its leader
    if (nextCol === now.col && span === now.span) return false;
    if (phone) setPhone(widget, { col: nextCol, span });
    else setBase(widget, { col: nextCol, span });
    return writeSection(store, file, at, section, key);
  }
  if (nextCol === now.col && nextRow === now.row && span === now.span) return false;
  return phone
    ? placePhone(store, file, at, j, pos, { key, places, rows })
    : placeWidget(store, file, at, j, pos, key, { places, rows });
}

export function linkWidget(store, file, at, j, to, gap = 0, { phone = false, row } = {}) {
  const section = listOf(store, file)[at];
  const widget = section.widgets[j];
  if (!widget) return null;
  if (to !== null) {
    if (to === widget.id || !section.widgets.some((x) => x.id === to)) return null;
    if (!Number.isInteger(gap)) return null;
  }
  const next = to === null ? undefined : { to, gap };
  // detached: it stays where it is, so it keeps the row it sits at now (the one shown, or the
  // chain's) instead of the leader's bottom plus the gap
  const now = settledAreas(section.widgets, phone, true, phone ? undefined : section.flow).get(widget.id)?.row;
  const keep = Number.isInteger(row) && row > 0 ? row : now;
  const stay = !next && keep ? { row: keep } : {};
  if (phone) {
    ownPhoneLayout(section, file);
    if (!hasPhoneArea(phoneOf(widget))) setPhone(widget, phoneAreaOf(widget, section.widgets));
    setPhone(widget, { link: next, ...stay });
  } else setBase(widget, { link: next, ...stay });
  if (next && makesLoop(section.widgets, widget.id, to, phone)) return null;
  return writeSection(store, file, at, section);
}

export function layerWidget(store, file, at, j, dir) {
  const section = listOf(store, file)[at];
  const widget = section.widgets[j];
  const layerOf = (widget) => (Number.isInteger(widget?.layer) ? widget.layer : 0);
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

export function placePhone(store, file, at, j, area, { key, places, rows = 0 } = {}) {
  const section = listOf(store, file)[at];
  ownPhoneLayout(section, file);
  storePlaces(section, j, places, true);
  const widget = section.widgets[j];
  const prevLink = linkOf(widget, true, section.widgets);
  const from = places?.[widget.id] || settledAreas(section.widgets, true).get(widget.id);
  const prevBottom = from.row + from.rows;
  const p = placeOf(area, MCOLS);
  setPhone(widget, p);
  applyAutoFollow(section, widget, p, { phone: true, places, prevLink, prevBottom });
  grow(section, Math.max(rows, phoneRowsOf(section)), true, file);
  return writeSection(store, file, at, section, key);
}

const indexesOf = (section, ids) =>
  (section?.widgets || []).flatMap((widget, j) => (ids.includes(widget.id) ? [j] : []));

export function moveWidgets(
  store,
  file,
  at,
  ids,
  dc,
  dr,
  { phone = false, places = {}, rows = 0 } = {},
) {
  const section = listOf(store, file)[at];
  const js = indexesOf(section, ids);
  if (!js.length || (!dc && !dr)) return false;
  if (phone) ownPhoneLayout(section, file);
  section.widgets.forEach((widget) => {
    const a = !ids.includes(widget.id) && places[widget.id];
    if (!a) return;
    if (phone) {
      if (hasPhoneArea(phoneOf(widget))) setPhone(widget, { row: a.row, rows: a.rows });
    } else setBase(widget, { row: a.row, rows: a.rows });
  });
  const settled = settledAreas(section.widgets, phone, true, phone ? undefined : section.flow);
  for (const j of js) {
    const widget = section.widgets[j];
    const from = places[widget.id] || settled.get(widget.id);
    const p = { col: from.col + dc, span: from.span, row: from.row + dr, rows: from.rows };
    const prevLink = linkOf(widget, phone, section.widgets);
    const prevBottom = from.row + from.rows;
    if (phone) setPhone(widget, placeOf(p, MCOLS));
    else setBase(widget, placeOf(p));
    applyAutoFollow(section, widget, placeOf(p, phone ? MCOLS : COLS), {
      phone,
      places,
      prevLink,
      prevBottom,
      movedIds: ids,
    });
  }
  if (phone) grow(section, Math.max(rows, phoneRowsOf(section)), true, file);
  else grow(section, Math.max(rows, rowsOf(section)));
  return writeSection(store, file, at, section);
}

export function removeWidgets(store, file, at, ids, shown) {
  const list = listOf(store, file);
  const section = list[at];
  if (!indexesOf(section, ids).length) return false;
  freeFollowersOf(section, ids, shown);
  section.widgets = section.widgets.filter((widget) => !ids.includes(widget.id));
  return writeDropMain(store, file, list, ids);
}

export function duplicateWidgets(store, file, at, ids, { shown, shownPhone } = {}) {
  const list = listOf(store, file);
  const section = list[at];
  const js = indexesOf(section, ids);
  if (!js.length) return [];
  const taken = idsOf(list);
  const settled = [settledAreas(section.widgets, false, true, section.flow), settledAreas(section.widgets, true)];
  const areaOf = (widget, phone = false) => {
    const pos = phone ? phoneOf(widget) : baseOf(widget);
    const p = settled[+phone].get(widget.id) ?? placeOf(pos, phone ? MCOLS : COLS);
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
  dropFollowerRows(section);
  write(store, file, list);
  return copies;
}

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
  if (templateIdOf(file)) {
    const list = listOf(store, file);
    list[at] = section;
    return write(store, file, list);
  }
  return writeSection(store, file, at, section);
}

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
