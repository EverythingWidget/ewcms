import { isObject, isThemeColor } from '../is.js';
import { unknownKeyProblems } from '../check/check-helpers.js';
import { TYPE_VARS, checkType, typeVarList } from '../layout/type.js';
import { LAYOUT_VARS, checkLayout, layoutVarList } from '../layout/contain.js';
import { PALETTE_VARS, checkColors, paletteVarList, roleColorsProblems } from './colors.js';
import { logoSizeProblems } from '../shell/logo-size.js';
import { checkHeaderRows } from '../shell/header-rows.js';
import { HEADER_LOOK_KEYS, checkHeaderSurface } from './header-look.js';

export { isThemeColor };

export const SCHEMES = Object.freeze([
  'normal',
  'light',
  'dark',
  'light dark',
  'dark light',
  'only light',
  'only dark',
]);

export const schemeValue = (v) =>
  typeof v === 'string' ? v.trim().toLowerCase().replace(/\s+/g, ' ') : '';

export const isScheme = (v) => SCHEMES.includes(schemeValue(v));

export const COLOR_KEYS = [
  ['brand', 'the brand color (--brand)'],
  ['themeColor', "the browser's theme-color meta"],
  ['scheme', "the browser's color-scheme meta"],
];

const colorOf = (theme, key) => {
  const v = isObject(theme?.color) ? theme.color[key] : undefined;
  return isThemeColor(v) ? v.toLowerCase() : '';
};

export const brandOf = (theme) => colorOf(theme, 'brand');

export const themeColorOf = (theme) => colorOf(theme, 'themeColor');

export const schemeOf = (theme) => {
  const v = isObject(theme?.color) ? theme.color.scheme : undefined;
  return isScheme(v) ? schemeValue(v) : '';
};

export function themeVarList(theme, fonts) {
  const brand = brandOf(theme);
  return [
    ...(brand ? [['--brand', brand]] : []),
    ...paletteVarList(theme),
    ...typeVarList(theme, fonts),
    ...layoutVarList(theme),
  ];
}

export const themeVars = (theme, fonts) =>
  themeVarList(theme, fonts)
    .map(([name, value]) => `${name}: ${value}`)
    .join('; ');

export const THEME_VARS = ['--brand', ...PALETTE_VARS, ...TYPE_VARS, ...LAYOUT_VARS];

const THEME_KEYS = ['palette', 'roleColors', 'roleColorsName', 'color', 'typography', 'layout', 'header'];

const COLOR_SHAPE = COLOR_KEYS.map(([key]) => key).join(', ');

export function checkTheme(d) {
  const out = [];
  out.push(...unknownKeyProblems(d, THEME_KEYS, 'theme setting'));
  if (d.color !== undefined) {
    if (!isObject(d.color)) out.push(`"color" must be an object { ${COLOR_SHAPE} }`);
    else
      for (const [k, v] of Object.entries(d.color)) {
        if (!COLOR_KEYS.some(([key]) => key === k))
          out.push(`"color.${k}" is not a color setting (${COLOR_SHAPE})`);
        else if (k === 'scheme') {
          if (!isScheme(v))
            out.push(
              `"color.scheme" must be ${SCHEMES.map((s) => JSON.stringify(s)).join(', ')}, not ${JSON.stringify(v)}`,
            );
        } else if (!isThemeColor(v))
          out.push(`"color.${k}" must be a hex color #rrggbb, not ${JSON.stringify(v)}`);
      }
  }
  return [
    ...out,
    ...checkColors(d),
    ...checkType(d.typography),
    ...checkLayout(d.layout),
    ...checkThemeHeader(d.header),
  ];
}

const THEME_HEADER_SHAPE = HEADER_LOOK_KEYS.join(', ');

function checkThemeHeader(h) {
  if (h === undefined) return [];
  if (!isObject(h)) return [`"header" must be an object { ${THEME_HEADER_SHAPE} }`];
  return [
    ...unknownKeyProblems(h, HEADER_LOOK_KEYS, 'theme header setting').map((p) => `header: ${p}`),
    ...logoSizeProblems(h.logoSize).map((p) => `header: ${p}`),
    ...checkHeaderRows(h).map((p) => `header: ${p}`),
    ...roleColorsProblems(h.roleColorsName).map((p) => `header: ${p}`),
    ...checkHeaderSurface(h).map((p) => `header: ${p}`),
  ];
}
