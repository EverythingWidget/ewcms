import { isObject } from '../is.js';
import { TEXT_STYLES } from '../layout/text-styles.js';
import { pointer } from '../helpers.js';

export const PALETTE_SIZE = 5;

export const PALETTE_SLOT_NAMES = Object.freeze([
  'Background end',
  'Near background',
  'Middle',
  'Near text',
  'Text end',
]);

export const DEFAULT_PALETTE = Object.freeze([
  '#050505',
  '#101010',
  '#212121',
  '#cfc8b8',
  '#f2efe9',
]);

export const ROLE_COLORS = Object.freeze([
  ['lightest', 'Lightest'],
  ['light', 'Light'],
  ['accent', 'Accent'],
  ['dark', 'Dark'],
  ['darkest', 'Darkest'],
]);
export const ROLE_COLORS_NAMES = Object.freeze(ROLE_COLORS.map(([name]) => name));

export const DEFAULT_ROLE_COLORS = 'darkest';

const camelToKebab = (s) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

export const ROLES = Object.freeze(
  [
    { key: 'background', label: 'Background', kind: 'fill', transparent: true, template: true },
    { key: 'text', label: 'Text', kind: 'text', template: true, on: 'background', min: 4.5 },
    { key: 'link', label: 'Link', kind: 'text', template: true, on: 'background', min: 4.5 },
    { key: 'accent', label: 'Accent', kind: 'text', template: true },
    {
      key: 'button',
      label: 'Primary button',
      kind: 'fill',
      transparent: true,
      glass: true,
      template: true,
    },
    {
      key: 'buttonText',
      label: 'Primary button text',
      kind: 'text',
      template: true,
      on: 'button',
      min: 4.5,
    },
    {
      key: 'buttonSecondary',
      label: 'Secondary button',
      kind: 'fill',
      transparent: true,
      glass: true,
      template: true,
    },
    {
      key: 'buttonSecondaryText',
      label: 'Secondary button text',
      kind: 'text',
      template: true,
      on: 'buttonSecondary',
      min: 4.5,
    },
    {
      key: 'buttonTertiary',
      label: 'Tertiary button',
      kind: 'fill',
      transparent: true,
      glass: true,
      template: true,
    },
    {
      key: 'buttonTertiaryText',
      label: 'Tertiary button text',
      kind: 'text',
      template: true,
      on: 'buttonTertiary',
      min: 4.5,
    },
    { key: 'line', label: 'Line', kind: 'fill', transparent: true, template: true },
    { key: 'header', label: 'Header', kind: 'fill', transparent: true },
    { key: 'headerText', label: 'Header text', kind: 'text', on: 'header', min: 4.5 },
    { key: 'curtain', label: 'Curtain', kind: 'fill' },
    { key: 'curtainText', label: 'Curtain text', kind: 'text', on: 'curtain', min: 4.5 },
  ].map((r) => ({
    transparent: false,
    glass: false,
    template: false,
    ...r,
    css: `--color-${camelToKebab(r.key)}`,
  })),
);
export const ROLE_KEYS = Object.freeze(ROLES.map((r) => r.key));
export const roleOf = (key) => ROLES.find((r) => r.key === key);

export const TEMPLATE_ROLES = Object.freeze(ROLES.filter((r) => r.template).map((r) => r.key));

export const TEXT_STYLE_PARENT = Object.freeze(
  Object.fromEntries(Object.keys(TEXT_STYLES).map((textStyle) => [textStyle, 'text'])),
);
export const HEADING_TEXT_STYLES = ['title', 'heading', 'subheading', 'statement'];
export const TEXT_STYLE_NAMES = Object.freeze(Object.keys(TEXT_STYLE_PARENT));

export const textStyleVar = (textStyle) => `--color-type-${textStyle}`;

export const ROLE_COLORS_DEFAULTS = Object.freeze({
  lightest: {
    background: 5,
    text: 1,
    link: 3,
    accent: 3,
    button: 'glass',
    buttonText: 1,
    buttonSecondary: 'transparent',
    buttonSecondaryText: 1,
    buttonTertiary: 'transparent',
    buttonTertiaryText: 1,
    line: 4,
    header: 5,
    headerText: 1,
    curtain: 4,
    curtainText: 1,
  },
  light: {
    background: 4,
    text: 1,
    link: 2,
    accent: 2,
    button: 'glass',
    buttonText: 1,
    buttonSecondary: 'transparent',
    buttonSecondaryText: 1,
    buttonTertiary: 'transparent',
    buttonTertiaryText: 1,
    line: 5,
    header: 4,
    headerText: 1,
    curtain: 5,
    curtainText: 1,
  },
  accent: {
    background: 3,
    text: 5,
    link: 4,
    accent: 4,
    button: 'glass',
    buttonText: 5,
    buttonSecondary: 'transparent',
    buttonSecondaryText: 5,
    buttonTertiary: 'transparent',
    buttonTertiaryText: 5,
    line: 2,
    header: 3,
    headerText: 5,
    curtain: 1,
    curtainText: 5,
  },
  dark: {
    background: 2,
    text: 5,
    link: 4,
    accent: 4,
    button: 'glass',
    buttonText: 5,
    buttonSecondary: 'transparent',
    buttonSecondaryText: 5,
    buttonTertiary: 'transparent',
    buttonTertiaryText: 5,
    line: 3,
    header: 1,
    headerText: 5,
    curtain: 1,
    curtainText: 5,
  },
  darkest: {
    background: 1,
    text: 5,
    link: 5,
    accent: 4,
    button: 'glass',
    buttonText: 5,
    buttonSecondary: 'transparent',
    buttonSecondaryText: 5,
    buttonTertiary: 'transparent',
    buttonTertiaryText: 5,
    line: 3,
    header: 2,
    headerText: 5,
    curtain: 2,
    curtainText: 5,
  },
});

export const BUTTON_MODES = Object.freeze(['color', 'glass', 'transparent']);
export const buttonModeOf = (v) => (v === 'glass' || v === 'transparent' ? v : 'color');

const mix = (a, pa, b) => `color-mix(in oklab, var(${a}) ${pa}%, ${b})`;
const glassMix = (t, step, alpha) =>
  `color-mix(in oklab, var(--color-accent) ${t}%, color-mix(in oklab, color-mix(in oklab, var(--color-background), var(--color-text) ${step}%) ${alpha}%, transparent))`;
export const SMART = Object.freeze(
  [
    {
      name: 'button-hover',
      css: `color-mix(in oklab, var(--color-button), var(--color-button-text) 12%)`,
      rule: 'Button, mixed 12% toward Button text (Transparent: Text at 10% over Background; Glass: the glass a step lighter)',
      whenTransparent: 'button',
      transparent: mix('--color-text', 10, 'var(--color-background)'),
      glass: glassMix(12, 20, 50),
    },
    {
      name: 'button-pressed',
      css: `color-mix(in oklab, var(--color-button), var(--color-background) 18%)`,
      rule: 'Button, mixed 18% toward Background (Transparent: Text at 18% over Background; Glass: the glass two steps lighter)',
      whenTransparent: 'button',
      transparent: mix('--color-text', 18, 'var(--color-background)'),
      glass: glassMix(16, 30, 58),
    },
    {
      name: 'link-hover',
      css: mix('--color-link', 65, 'var(--color-background)'),
      rule: 'Link at 65% over Background',
    },
    {
      name: 'faded',
      css: mix('--color-text', 60, 'var(--color-background)'),
      rule: 'Text at 60% over Background',
    },
    { name: 'focus', css: 'var(--color-accent)', rule: 'Accent, as a ring outside the element' },
    {
      name: 'disabled',
      css: mix('--color-text', 35, 'var(--color-background)'),
      rule: 'Text at 35% over Background',
    },
    {
      name: 'line-hover',
      css: `color-mix(in oklab, var(--color-line), var(--color-text) 35%)`,
      rule: 'Line, mixed 35% toward Text',
      whenTransparent: 'line',
      transparent: 'transparent',
    },
    {
      name: 'selection',
      css: mix('--color-accent', 35, 'var(--color-background)'),
      rule: 'Accent at 35% over Background',
    },
    {
      name: 'header-glass',
      css: mix('--color-header', 93, 'transparent'),
      rule: 'Header, a little see-through over the page',
    },
    {
      name: 'field',
      css: `color-mix(in oklab, var(--color-background), var(--color-text) 6%)`,
      rule: 'Background, mixed 6% toward Text',
    },
  ].map((s) => ({ ...s, var: `--smart-${s.name}` })),
);

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
export const isSlot = (v) => Number.isInteger(v) && v >= 1 && v <= PALETTE_SIZE;
const isHex = (v) => typeof v === 'string' && HEX.test(v);

export const isPaletteColor = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);

export const isRoleValue = (v, transparent = false, glass = false) =>
  isSlot(v) || isHex(v) || (transparent && v === 'transparent') || (glass && v === 'glass');

export const OPACITY_ROLES = Object.freeze(
  ROLES.filter((r) => r.kind === 'fill').map((r) => r.key),
);
export const TEMPLATE_OPACITY_ROLES = Object.freeze(
  OPACITY_ROLES.filter((k) => TEMPLATE_ROLES.includes(k)),
);
export const isOpacity = (v) => Number.isInteger(v) && v >= 0 && v <= 100;

export function opacityOf(set, keys = OPACITY_ROLES) {
  const o = isObject(set?.opacity) ? set.opacity : {};
  const out = {};
  for (const k of keys) if (isOpacity(o[k]) && o[k] < 100) out[k] = o[k];
  return out;
}

export const roleCss = (v, pct) =>
  pct === undefined || pct >= 100 || v === 'transparent' || v === 'glass'
    ? valueCss(v)
    : `color-mix(in srgb, ${valueCss(v)} ${pct}%, transparent)`;

export function ownPaletteOf(theme) {
  const p = theme?.palette;
  return Array.isArray(p) && p.length === PALETTE_SIZE && p.every(isPaletteColor)
    ? p.map((c) => c.toLowerCase())
    : null;
}

export function paletteOf(theme) {
  const own = ownPaletteOf(theme);
  if (own) return own;
  const brand = isObject(theme?.color) ? theme.color.brand : undefined;
  const out = [...DEFAULT_PALETTE];
  if (isPaletteColor(brand)) out[3] = brand.toLowerCase();
  return out;
}

export function paletteVarList(theme) {
  const p = paletteOf(theme);
  return p.map((c, i) => [`--palette-${i + 1}`, c]).filter(([, c], i) => c !== DEFAULT_PALETTE[i]);
}
export const PALETTE_VARS = Array.from({ length: PALETTE_SIZE }, (_, i) => `--palette-${i + 1}`);

export function pagePaletteOf(page) {
  const p = page?.palette;
  if (!Array.isArray(p) || p.length !== PALETTE_SIZE) return null;
  if (!p.every((c) => c === null || isPaletteColor(c)) || p.every((c) => c === null)) return null;
  return p.map((c) => (c === null ? null : c.toLowerCase()));
}

export const pagePaletteVarList = (page) =>
  (pagePaletteOf(page) || []).flatMap((c, i) => (c ? [[`--palette-${i + 1}`, c]] : []));

export const pagePaletteAttr = (page) => (pagePaletteOf(page) || []).map((c) => c || '').join(',');

export function checkPagePalette(v) {
  if (v === undefined) return [];
  const ok =
    Array.isArray(v) &&
    v.length === PALETTE_SIZE &&
    v.every((c) => c === null || isPaletteColor(c));
  return ok
    ? []
    : [
        `"palette" must be ${PALETTE_SIZE} entries, slot 1 first, each a color "#rrggbb" or null (the site's)`,
      ];
}

export const siteRoleColorsOf = (theme) =>
  ROLE_COLORS_NAMES.includes(theme?.roleColorsName) ? theme.roleColorsName : DEFAULT_ROLE_COLORS;

export const roleColorsClass = (name) => (ROLE_COLORS_NAMES.includes(name) ? `rc-${name}` : '');

export const withRoleColors = (base, name) =>
  roleColorsClass(name) ? `${base} ${roleColorsClass(name)}` : base;

export const roleColorsProblems = (name) =>
  name === undefined || ROLE_COLORS_NAMES.includes(name)
    ? []
    : [
        `"roleColorsName" must be one of the role colors: ${ROLE_COLORS_NAMES.map((n) => JSON.stringify(n)).join(', ')}, not ${JSON.stringify(name)}`,
      ];

export const templateClass = (id) =>
  `tpl-${String(id)
    .replace(/^tpl-/, '')
    .replace(/[^\w-]/g, '-')}`;

export const own = (theme, name) => {
  const t = isObject(theme?.roleColors) ? theme.roleColors[name] : undefined;
  return isObject(t) ? t : {};
};

export function rolesOf(theme, name) {
  const set = own(theme, name);
  const out = {};
  for (const r of ROLES) {
    const v = set[r.key];
    out[r.key] = isRoleValue(v, r.transparent, r.glass)
      ? normal(v)
      : ROLE_COLORS_DEFAULTS[name][r.key];
  }
  return out;
}

const normal = (v) => (typeof v === 'string' ? v.toLowerCase() : v);

export function textStyleRolesOf(set) {
  const t = isObject(set?.textStyles) ? set.textStyles : {};
  const out = {};
  for (const textStyle of TEXT_STYLE_NAMES)
    if (isRoleValue(t[textStyle])) out[textStyle] = normal(t[textStyle]);
  return out;
}

export function templateRolesOf(theme, name, id) {
  const all = own(theme, name).templates;
  const set = isObject(all) && isObject(all[id]) ? all[id] : {};
  const roles = {};
  for (const k of TEMPLATE_ROLES)
    if (isRoleValue(set[k], roleOf(k).transparent, roleOf(k).glass)) roles[k] = normal(set[k]);
  return {
    roles,
    textStyles: textStyleRolesOf(set),
    opacity: opacityOf(set, TEMPLATE_OPACITY_ROLES),
  };
}

export function templateRoleCopies(theme, from, to) {
  if (!isObject(theme?.roleColors) || !from || !to || from === to) return [];
  return Object.entries(theme.roleColors).flatMap(([name, t]) => {
    const tpl = isObject(t) && isObject(t.templates) ? t.templates : null;
    return tpl && isObject(tpl[from]) && tpl[to] === undefined
      ? [[pointer(['roleColors', name, 'templates', to]), structuredClone(tpl[from])]]
      : [];
  });
}

export const valueCss = (v) =>
  v === 'transparent' || v === 'glass'
    ? 'transparent'
    : isSlot(v)
      ? `var(--palette-${v})`
      : String(v);
