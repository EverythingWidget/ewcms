import { isObject } from '../is.js';

export const HEADER_BORDERS = Object.freeze(['none', 'thin', 'medium', 'thick']);
export const HEADER_BORDER_COLORS = Object.freeze(['line', 'text', 'accent']);
export const HEADER_SHADOWS = Object.freeze(['none', 'soft', 'medium']);
export const HEADER_SUBMENU_STYLES = Object.freeze(['dropdown', 'mega']);
export const HEADER_POSITIONS = Object.freeze(['fixed', 'static']);

export const HEADER_LOOK_KEYS = [
  'logoSize',
  'rows',
  'rowsPhone',
  'roleColorsName',
  'border',
  'borderColor',
  'shadow',
  'submenuStyle',
];

export const headerBorderOf = (v) => (HEADER_BORDERS.includes(v) ? v : 'none');
export const headerBorderColorOf = (v) => (HEADER_BORDER_COLORS.includes(v) ? v : 'line');
export const headerShadowOf = (v) => (HEADER_SHADOWS.includes(v) ? v : 'none');
export const headerSubmenuStyleOf = (v) =>
  HEADER_SUBMENU_STYLES.includes(v) ? v : 'dropdown';
export const headerPositionOf = (v) => (HEADER_POSITIONS.includes(v) ? v : 'fixed');
export const headerOverlayOf = (v) => v === true;

export function checkHeaderSurface(h) {
  const out = [];
  if (h?.border !== undefined && !HEADER_BORDERS.includes(h.border))
    out.push(
      `"border" must be ${HEADER_BORDERS.map((v) => JSON.stringify(v)).join(', ')}, not ${JSON.stringify(h.border)}`,
    );
  if (h?.borderColor !== undefined && !HEADER_BORDER_COLORS.includes(h.borderColor))
    out.push(
      `"borderColor" must be ${HEADER_BORDER_COLORS.map((v) => JSON.stringify(v)).join(', ')}, not ${JSON.stringify(h.borderColor)}`,
    );
  if (h?.shadow !== undefined && !HEADER_SHADOWS.includes(h.shadow))
    out.push(
      `"shadow" must be ${HEADER_SHADOWS.map((v) => JSON.stringify(v)).join(', ')}, not ${JSON.stringify(h.shadow)}`,
    );
  if (h?.submenuStyle !== undefined && !HEADER_SUBMENU_STYLES.includes(h.submenuStyle))
    out.push(
      `"submenuStyle" must be ${HEADER_SUBMENU_STYLES.map((v) => JSON.stringify(v)).join(', ')}, not ${JSON.stringify(h.submenuStyle)}`,
    );
  return out;
}

export function checkHeaderLayout(h) {
  const out = [];
  if (h?.position !== undefined && !HEADER_POSITIONS.includes(h.position))
    out.push(
      `"position" must be ${HEADER_POSITIONS.map((v) => JSON.stringify(v)).join(', ')}, not ${JSON.stringify(h.position)}`,
    );
  if (h?.overlay !== undefined && typeof h.overlay !== 'boolean')
    out.push(`"overlay" must be true or false, not ${JSON.stringify(h.overlay)}`);
  return out;
}

export function headerSurfaceAttrs(header) {
  const border = headerBorderOf(header?.border);
  const borderColor = headerBorderColorOf(header?.borderColor);
  const shadow = headerShadowOf(header?.shadow);
  const attrs = [];
  if (border !== 'none') {
    attrs.push(`data-border="${border}"`);
    if (borderColor !== 'line') attrs.push(`data-border-color="${borderColor}"`);
  }
  if (shadow !== 'none') attrs.push(`data-shadow="${shadow}"`);
  if (headerPositionOf(header?.position) === 'static') attrs.push('data-position="static"');
  if (headerOverlayOf(header?.overlay)) attrs.push('data-overlay');
  return attrs.length ? ` ${attrs.join(' ')}` : '';
}

const themeHeaderOf = (theme) => (isObject(theme?.header) ? theme.header : {});

export function headerLookOf(theme, header) {
  const own = themeHeaderOf(theme);
  const old = isObject(header) ? header : {};
  const out = { ...old };
  for (const key of HEADER_LOOK_KEYS) if (own[key] !== undefined) out[key] = own[key];
  return out;
}

export const oldHeaderLookKeys = (header) =>
  isObject(header) ? HEADER_LOOK_KEYS.filter((key) => header[key] !== undefined) : [];

export function rewriteHeaderLook(theme, header) {
  const nextTheme = structuredClone(isObject(theme) ? theme : {});
  const nextHeader = structuredClone(isObject(header) ? header : {});
  const conflicts = [];
  for (const key of oldHeaderLookKeys(nextHeader)) {
    const own = themeHeaderOf(nextTheme)[key];
    if (own !== undefined && JSON.stringify(own) !== JSON.stringify(nextHeader[key])) {
      conflicts.push(key);
      continue;
    }
    if (own === undefined) {
      if (!isObject(nextTheme.header)) nextTheme.header = {};
      nextTheme.header[key] = nextHeader[key];
    }
    delete nextHeader[key];
  }
  return { theme: nextTheme, header: nextHeader, conflicts };
}
