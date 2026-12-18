import { isObject } from './is.js';

export const HEADER_LOOK_KEYS = ['logoSize', 'rows', 'rowsPhone', 'roleColorsName'];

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
