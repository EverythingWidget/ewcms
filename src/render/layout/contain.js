import { COLS, MCOLS } from './grid.js';
import { isObject } from '../is.js';
import { STYLE_KEYS } from '../../widgets/list/item-style.js';
import { layoutSpaceVars, spaceRows } from './space.js';

export const CONTAINED = 115;
export const CONTAINED_MIN = 60;
const padAt = (vw) => Math.min(40, Math.max(16, vw * 0.026));

export function containedOf(theme) {
  const n = theme?.layout?.containedCols;
  return Number.isInteger(n) && n >= CONTAINED_MIN && n <= COLS ? n : CONTAINED;
}

export const MAX_WIDTH_MIN = 600;
export const MAX_WIDTH_MAX = 4000;
export const isMaxWidth = (v) => Number.isInteger(v) && v >= MAX_WIDTH_MIN && v <= MAX_WIDTH_MAX;

export const containedWidth = (vw, n = CONTAINED, maxWidth) =>
  Math.min(vw - 2 * padAt(vw), (vw * n) / COLS, isMaxWidth(maxWidth) ? maxWidth : Infinity);

export const gridRowPx = (vw, n = CONTAINED, phone = false) =>
  phone ? (vw - 2 * padAt(vw)) / MCOLS : containedWidth(vw, n) / COLS;

export const BUTTON_SURFACES = ['glass', 'flat'];
export const GLASS_BACKDROP = 'blur(22px) saturate(180%)';
export const BUTTON_SHAPE_KEYS = [
  ['radius', '--btn-radius'],
  ['paddingX', '--btn-pad-x'],
  ['paddingY', '--btn-pad-y'],
];

const isPx = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;

export const NAV_ACTIVE_STYLES = ['fill', 'underline'];
export const NAV_SHAPE_KEYS = [
  ['radius', '--nav-radius'],
  ['activeRadius', '--nav-active-radius'],
];
export const LIST_DEFAULT_KEYS = [
  ['radius', '--item-radius'],
  ['padding', '--item-pad'],
  ['imageRatio', '--item-image-ratio'],
];
export const NAV_UNDERLINE_VARS = [
  ['--nav-active-bg', 'transparent'],
  ['--nav-active-color', 'var(--color-text)'],
  ['--nav-active-line', 'underline'],
];

const ratioCss = (ratio) => ratio.replace('/', ' / ');

export function layoutVarList(theme) {
  const out = [];
  const n = containedOf(theme);
  if (n !== CONTAINED) out.push(['--contain', String(n)]);
  const layout = isObject(theme?.layout) ? theme.layout : {};
  if (isMaxWidth(layout.maxWidth)) out.push(['--max-width', `${layout.maxWidth}px`]);
  if (isPx(layout.radius)) out.push(['--radius', `${layout.radius}px`]);
  const buttons = isObject(layout.buttons) ? layout.buttons : {};
  for (const [key, name] of BUTTON_SHAPE_KEYS)
    if (isPx(buttons[key])) out.push([name, `${buttons[key]}px`]);
  if (buttons.surface === 'flat') out.push(['--btn-backdrop', 'none']);
  else if (buttons.surface === 'glass') out.push(['--btn-backdrop', GLASS_BACKDROP]);
  const nav = isObject(layout.nav) ? layout.nav : {};
  for (const [key, name] of NAV_SHAPE_KEYS)
    if (isPx(nav[key])) out.push([name, `${nav[key]}px`]);
  if (nav.activeStyle === 'underline') out.push(...NAV_UNDERLINE_VARS);
  const list = isObject(layout.list) ? layout.list : {};
  for (const [key, name] of LIST_DEFAULT_KEYS) {
    const v = list[key];
    if (key === 'imageRatio') {
      if (STYLE_KEYS.imageRatio.includes(v)) out.push([name, ratioCss(v)]);
    } else if (isPx(v)) out.push([name, `${v}px`]);
  }
  for (const d of layoutSpaceVars(theme)) out.push(d.split(': '));
  return out;
}

export const layoutVars = (theme) =>
  layoutVarList(theme)
    .map(([name, value]) => `${name}: ${value}`)
    .join('; ');

export const LAYOUT_VARS = [
  '--contain',
  '--max-width',
  '--section-space',
  '--section-space-phone',
  '--radius',
  ...BUTTON_SHAPE_KEYS.map(([, name]) => name),
  '--btn-backdrop',
  ...NAV_SHAPE_KEYS.map(([, name]) => name),
  ...NAV_UNDERLINE_VARS.map(([name]) => name),
  ...LIST_DEFAULT_KEYS.map(([, name]) => name),
];

export function checkLayout(l) {
  if (l === undefined) return [];
  if (!l || typeof l !== 'object' || Array.isArray(l))
    return [
      '"layout" must be an object { containedCols, maxWidth, sectionSpace, sectionSpacePhone, radius, buttons, nav, list }',
    ];
  const out = [];
  const n = l.containedCols;
  if (n !== undefined && !(Number.isInteger(n) && n >= CONTAINED_MIN && n <= COLS))
    out.push(
      `"layout.containedCols" must be a whole number of columns from ${CONTAINED_MIN} to ${COLS}`,
    );
  if (l.maxWidth !== undefined && !isMaxWidth(l.maxWidth))
    out.push(
      `"layout.maxWidth" must be a whole number of px from ${MAX_WIDTH_MIN} to ${MAX_WIDTH_MAX}`,
    );
  const rows = (key) => {
    if (l[key] !== undefined && spaceRows(l[key]) === null)
      out.push(`"layout.${key}" must be a whole number of rows from 0 to 999`);
  };
  rows('sectionSpace');
  rows('sectionSpacePhone');
  if (l.radius !== undefined && !isPx(l.radius))
    out.push('"layout.radius" must be a number of px, 0 or more');
  const b = l.buttons;
  if (b !== undefined) {
    if (!isObject(b))
      out.push('"layout.buttons" must be an object { radius, paddingX, paddingY, surface }');
    else {
      const shape = BUTTON_SHAPE_KEYS.map(([key]) => key);
      for (const [key, v] of Object.entries(b)) {
        if (shape.includes(key)) {
          if (!isPx(v)) out.push(`"layout.buttons.${key}" must be a number of px, 0 or more`);
        } else if (key === 'surface') {
          if (!BUTTON_SURFACES.includes(v))
            out.push(`"layout.buttons.surface" must be ${BUTTON_SURFACES.join(' or ')}`);
        } else out.push(`"layout.buttons.${key}" is not a button shape setting`);
      }
    }
  }
  const nav = l.nav;
  if (nav !== undefined) {
    if (!isObject(nav))
      out.push('"layout.nav" must be an object { radius, activeRadius, activeStyle }');
    else
      for (const [key, v] of Object.entries(nav)) {
        if (NAV_SHAPE_KEYS.some(([n]) => n === key)) {
          if (!isPx(v)) out.push(`"layout.nav.${key}" must be a number of px, 0 or more`);
        } else if (key === 'activeStyle') {
          if (!NAV_ACTIVE_STYLES.includes(v))
            out.push(`"layout.nav.activeStyle" must be ${NAV_ACTIVE_STYLES.join(' or ')}`);
        } else out.push(`"layout.nav.${key}" is not a navigation shape setting`);
      }
  }
  const list = l.list;
  if (list !== undefined) {
    if (!isObject(list))
      out.push('"layout.list" must be an object { radius, padding, imageRatio }');
    else
      for (const [key, v] of Object.entries(list)) {
        if (key === 'imageRatio') {
          if (!STYLE_KEYS.imageRatio.includes(v))
            out.push(
              `"layout.list.imageRatio" must be one of ${STYLE_KEYS.imageRatio.map((a) => JSON.stringify(a)).join(', ')}`,
            );
        } else if (LIST_DEFAULT_KEYS.some(([n]) => n === key)) {
          if (!isPx(v)) out.push(`"layout.list.${key}" must be a number of px, 0 or more`);
        } else out.push(`"layout.list.${key}" is not a list default`);
      }
  }
  const keys = [
    'containedCols',
    'maxWidth',
    'sectionSpace',
    'sectionSpacePhone',
    'radius',
    'buttons',
    'nav',
    'list',
  ];
  for (const k of Object.keys(l))
    if (!keys.includes(k)) out.push(`"layout.${k}" is not a layout setting`);
  return out;
}
