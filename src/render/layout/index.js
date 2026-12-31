import { esc, ed, editRef, editable, setEditable, slugify, warnOnce, atPlace } from '../helpers.js';
import { WIDGET_TYPES } from '../../widgets/index.js';
import { newId } from './ids.js';
import { motionAttrs } from './motion.js';
import { keysOf, missingOf, resolveWidget } from './bindings.js';
import { hideMissing, missingState } from './missing.js';
import { isSegments } from './segments.js';
import { fromSectionOf, widgetItems } from './source.js';
import { COLS, baseOf, isVerticalDivider, phoneAreaOf, placeOf, setBase, showOnOf } from './grid.js';
import { spaceBelowOf, spaceRows } from './space.js';
import { linkOf, settledAreas } from './links.js';
import { placeClass, placeVars } from './place.js';
import { withRootAttrs } from './root-attrs.js';
import { backgroundClass, backgroundVars, renderBackground } from './background.js';
import { contentPath, FOOTER, isFromRef } from '../content/files.js';
import {
  dividerClass,
  dividersOf,
  dividerVars,
  followsDivider,
  lastShownSection,
} from './divider.js';
import { withRoleColors } from '../theme/colors.js';

export {
  COLS,
  MCOLS,
  fitRows,
  halfArea,
  hasPhoneArea,
  phoneAreaOf,
  phoneStack,
  SHOW_ON,
  hiddenOn,
  showOnOf,
  placeOf,
  baseOf,
  phoneOf,
  setBase,
  setPhone,
  storesRows,
} from './grid.js';
export {
  clampSpaceRows,
  siteSectionSpaceOf,
  siteSectionSpacePhoneOf,
  spaceBelowOf,
  spaceBelowPhoneOf,
  spaceRows,
} from './space.js';
export { linkOf, linkProblems, makesLoop, settledAreas } from './links.js';
export {
  autoFollowLink,
  autoFollowUnder,
  isFlushUnder,
  pickFlushLeader,
  sharedColumns,
} from './auto-follow.js';
export const HEIGHTS = ['custom', 'auto', 'third', 'half', 'full'];
export const MAX_MIN_ROWS = 999;
export const minRowsOf = (s) =>
  s?.height === 'custom' && Number.isInteger(s.rows?.min) && s.rows.min >= 1
    ? Math.min(s.rows.min, MAX_MIN_ROWS)
    : 0;
export const phoneHeightOf = (s) =>
  HEIGHTS.includes(s?.phone?.height) ? s.phone.height : heightOf(s);
export const phoneMinRowsOf = (s) => {
  if (phoneHeightOf(s) !== 'custom') return 0;
  const own = s.phone?.rows?.min;
  if (Number.isInteger(own) && own >= 1) return Math.min(own, MAX_MIN_ROWS);
  return Math.ceil(minRowsOf(s) / 2);
};
export const WIDTHS = ['contained', 'full'];
const RESERVED_IDS = ['main', 'portal', 'page-curtains', 'theme-vars', 'phone-menu'];

export const heightOf = (s) => (HEIGHTS.includes(s?.height) ? s.height : 'auto');

export const anchorOf = (name) => slugify(typeof name === 'string' ? name : '');
const isAnchor = (a) => /^[a-z][a-z0-9-]*$/.test(a) && !RESERVED_IDS.includes(a);
export const SIZES = ['auto', 'aspect', 'rows'];
export const ASPECT_PRESETS = Object.freeze(
  [
    ['1:1', 'square'],
    ['4:5', 'portrait'],
    ['5:4', 'landscape'],
    ['3:4', 'portrait'],
    ['4:3', 'landscape'],
    ['2:3', 'portrait'],
    ['3:2', 'landscape'],
    ['9:16', 'portrait'],
    ['16:9', 'landscape'],
    ['21:9', 'ultrawide'],
  ].map(([value, kind]) => Object.freeze({ value, kind })),
);
export const ASPECTS = ASPECT_PRESETS.map((p) => p.value);

export function ratioOf(text) {
  const m = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(String(text ?? '').trim());
  return m && Number(m[1]) > 0 && Number(m[2]) > 0 ? [Number(m[1]), Number(m[2])] : null;
}

export const sizeOf = (widget) => (SIZES.includes(widget?.size) ? widget.size : 'auto');

export function newWidget(type, taken, pos = {}) {
  const { config = {}, ...rest } = structuredClone(WIDGET_TYPES[type].defaults || {});
  const widget = { id: newId('wdg', taken), type, ...rest, config };
  setBase(widget, { col: 1, span: COLS, row: 1, rows: 8, ...pos });
  return widget;
}

export function newSection(taken, widgets = []) {
  return { id: newId('sec', taken), widgets };
}

export function rowsOf(section) {
  const widgets = Array.isArray(section?.widgets) ? section.widgets : [];
  return Math.max(
    1,
    ...[...settledAreas(widgets, false, true, section?.flow).values()].map((p) => p.row + p.rows - 1),
  );
}

export function phoneRowsOf(section) {
  const widgets = Array.isArray(section?.widgets) ? section.widgets : [];
  return Math.max(
    Math.ceil(rowsOf(section) / 2),
    ...[...settledAreas(widgets, true).values()].map((m) => m.row + m.rows - 1),
  );
}

export function sectionVars(s) {
  const min = minRowsOf(s);
  const m = phoneMinRowsOf(s);
  const below = spaceBelowOf(s);
  const phoneBelow = spaceRows(s?.phone?.spaceBelow);
  return (
    `--rows:${Math.max(rowsOf(s), min)};--mrows:${Math.max(phoneRowsOf(s), m)}` +
    (min ? `;--minrows:${min}` : '') +
    (m ? `;--mminrows:${m}` : '') +
    (below ? `;--space-below:${below}` : '') +
    (phoneBelow !== null ? `;--space-below-phone:${phoneBelow}` : '') +
    backgroundVars(s)
  );
}

export function sectionClass(s) {
  const h = heightOf(s) === 'custom' && !minRowsOf(s) ? 'auto' : heightOf(s);
  const own = HEIGHTS.includes(s?.phone?.height);
  const m = phoneHeightOf(s) === 'custom' && !phoneMinRowsOf(s) ? 'auto' : phoneHeightOf(s);
  return withRoleColors(
    'sec' +
      (h !== 'auto' ? ` sec--h-${h}` : '') +
      (own ? ` sec--mh-${m}` : '') +
      (s?.width === 'full' ? ' sec--full' : '') +
      (s?.flow === 'stacked' ? ' sec--stacked' : '') +
      backgroundClass(s),
    s?.roleColorsName,
  );
}

export function nameProblems(sections) {
  const list = Array.isArray(sections) ? sections : [];
  const first = new Map();
  return list.map((s, at) => {
    const name = s?.name;
    if (name === undefined || name === '') return '';
    if (typeof name !== 'string') return 'must be text';
    const a = anchorOf(name);
    if (!a) return "needs a letter or a digit (it becomes the section's #anchor)";
    if (!/^[a-z]/.test(a)) return `#${a} must start with a letter (a number is an image's link)`;
    if (RESERVED_IDS.includes(a)) return `#${a} is taken by the page itself`;
    if (first.has(a)) return `#${a} is already section ${first.get(a) + 1}'s anchor`;
    first.set(a, at);
    return '';
  });
}

export function sectionAnchor(s) {
  const a = anchorOf(s?.name);
  return isAnchor(a) ? a : '';
}

export function widgetClass(widget) {
  const size = sizeOf(widget);
  const aspect = size === 'aspect' && ratioOf(widget?.aspect);
  const verticalDivider = isVerticalDivider(widget);
  return (
    `wgt wgt--${widget?.type}` +
    (aspect
      ? ' wgt--aspect'
      : (size === 'auto' || size === 'aspect') && !verticalDivider
        ? ' wgt--auto'
        : '') +
    placeClass(widget) +
    ({ desktop: ' wgt--m-hidden', phone: ' wgt--d-hidden' }[showOnOf(widget)] || '')
  );
}

export function widgetVars(widget, widgets, stackPhones = true, flow) {
  const stackedFlow = flow === 'stacked';
  const p = stackedFlow
    ? placeOf(baseOf(widget))
    : (settledAreas(widgets, false, true, flow).get(widget?.id) ?? placeOf(baseOf(widget)));
  const m =
    settledAreas(widgets, true, stackPhones).get(widget?.id) ??
    phoneAreaOf(widget, stackPhones ? widgets : undefined);
  const ratio = sizeOf(widget) === 'aspect' ? ratioOf(widget?.aspect) : null;
  return (
    `--c:${p.col};--s:${p.span};--r:${p.row};--rs:${p.rows}` +
    (Number.isInteger(widget?.layer) && widget.layer !== 0 ? `;--z:${widget.layer}` : '') +
    (ratio ? `;--ar:${ratio[0]} / ${ratio[1]}` : '') +
    placeVars(widget) +
    `;--mc:${m.col};--ms:${m.span};--mr:${m.row};--mrs:${m.rows}`
  );
}

export function widgetLinks(widget, widgets) {
  const d = linkOf(widget);
  const m = linkOf(widget, true, widgets);
  return {
    'data-link': d ? `${d.to} ${d.gap}` : null,
    'data-mlink': m ? `${m.to} ${m.gap}` : null,
  };
}

const linkAttrs = (widget, widgets) =>
  Object.entries(widgetLinks(widget, widgets))
    .filter(([, v]) => v !== null)
    .map(([k, v]) => ` ${k}="${esc(v)}"`)
    .join('');

function renderWidget(ctx, route, file, section, at, j, widget, siblings, leads) {
  const label = WIDGET_TYPES[widget?.type]?.label;
  const here = `${contentPath(file)}: section ${at + 1}, widget ${j + 1}${label ? ` (${label})` : ''}`;
  return atPlace(here, () =>
    renderWidgetHere(ctx, route, file, section, at, j, widget, siblings, leads),
  );
}

function renderWidgetHere(ctx, route, file, section, at, j, widget, siblings, leads) {
  if (widget?.config?.enabled === false && !editable) return '';
  const t = WIDGET_TYPES[widget?.type];
  const where = `${contentPath(file)}: section ${at + 1}, widget ${j + 1}`;
  if (!t) {
    warnOnce(`${where}: unknown widget type "${widget?.type}": skipped`, 'layout');
    return '';
  }
  const parts = (path) =>
    section?.editParts
      ? [...section.editParts, 'widgets', widget?.id, ...[path].flat()]
      : ['sections', section?.id, 'widgets', widget?.id, ...[path].flat()];
  const host = section?.editFile || file;
  const shown = widgetItems(ctx, route, widget, t);
  const { item } = shown;
  if (t.item && !item) {
    warnOnce(`${where}: a "${t.type}" widget shows an item: it has none: skipped`, 'layout');
    return '';
  }
  const items = t.list ? shown.items || [] : undefined;
  const scope = { item, keys: keysOf(ctx, shown.source), sources: ctx.sources, items };
  const gone = missingState(ctx, widget, t, scope, { hide: hideMissing(widget.config) });
  if (gone.skip) return '';
  const noValue = gone.attr;
  const bound = (value, path) => {
    const attr = ` data-bound="${esc(editRef(host, parts(path)))}"`;
    const miss = missingOf({ v: value }, { settings: [{ key: 'v' }] }, scope).missing.length;
    return miss ? `${attr} data-bound-missing` : attr;
  };
  const api = {
    id: widget.id,
    file: host,
    top: at === 0 && file !== FOOTER,
    ...shown,
    scopeItems: items,
    ed: (path, type, opts) => {
      const value = [path].flat().reduce((v, k) => v?.[k], widget);
      if (!isSegments(value)) return ed(host, parts(path), type, opts);
      return editable ? bound(value, path) : '';
    },
  };
  const data = resolveWidget(widget, t, { ...scope, placeholders: editable });
  if (!editable && typeof t.skipPublic === 'function' && t.skipPublic(data)) return '';
  const marker = editable ? ` data-widget="${esc(widget.id)}"` : '';
  const lead = !editable && leads?.has(widget) ? ` data-lead="${esc(widget.id)}"` : '';
  const hidden = widget.config?.enabled === false ? ' hidden' : '';
  return withRootAttrs(t.render(data, ctx, api), {
    cls: widgetClass(widget),
    style: widgetVars(widget, siblings, true, section?.flow),
    attrs: `${marker}${lead}${linkAttrs(widget, siblings)}${motionAttrs(widget)}${noValue}${hidden}`,
  });
}

function followedWidgets(list) {
  const byId = new Map(list.filter((w) => w?.id).map((w) => [w.id, w]));
  const out = new Set();
  for (const s of list) {
    for (const v of Object.values(widgetLinks(s, list))) {
      const to = byId.get(v?.split(' ')[0]);
      if (to && to !== s) out.add(to);
    }
  }
  return out;
}

export function renderSection(ctx, route, file, section, at, divider = null) {
  section = fromSectionOf(section, route, ctx);
  if (section?.enabled === false && !editable) return '';
  if (section?.missing) return '';
  const list = Array.isArray(section?.widgets) ? section.widgets : [];
  const editingFrom = isFromRef(section) && route?.editFrom === section.from?.property;
  const locked =
    editable &&
    (typeof section?.synced === 'string' ||
      (isFromRef(section) && !editingFrom) ||
      (!!route?.editFrom && !editingFrom));
  const fromMark =
    editable && isFromRef(section) ? ` data-from="${esc(section.from?.property || '')}"` : '';
  const was = editable;
  if (locked) setEditable(false);
  let widgets;
  try {
    const leads = editable ? null : followedWidgets(list);
    widgets = list
      .map((widget, j) => renderWidget(ctx, route, file, section, at, j, widget, list, leads))
      .join('');
  } finally {
    if (locked) setEditable(was);
  }
  const marker = editable
    ? ` data-sec="${esc(section?.id ?? '')}"${locked && section.synced ? ` data-synced="${esc(section.synced)}"` : ''}${fromMark}`
    : '';
  const anchor = sectionAnchor(section);
  const hidden = section?.enabled === false ? ' hidden' : '';
  const bg = atPlace(`${contentPath(file)}: section ${at + 1}`, () =>
    renderBackground(ctx, section, { top: at === 0 && file !== FOOTER }),
  );
  return `<section${anchor ? ` id="${anchor}"` : ''} class="${sectionClass(section)}${dividerClass(divider?.own, divider?.under)}"${marker} style="${sectionVars(section)}${dividerVars(divider?.own, divider?.under, divider?.layer)}"${hidden}>${bg}${widgets}</section>`;
}

export function renderSections(ctx, route, file, sections, { above = null } = {}) {
  const list = Array.isArray(sections) ? sections : [];
  const dividers = dividersOf(list, above);
  return list.map((s, at) => renderSection(ctx, route, file, s, at, dividers[at])).join('');
}

export { followsDivider, lastShownSection };
