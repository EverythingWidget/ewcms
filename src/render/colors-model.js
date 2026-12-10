/**
 * The site's colors (content/theme.json): one palette of 5 colors and 5 role colors that give
 * them jobs (roles), with sub-roles per text style and per item template. Sections and the
 * header pick one of the role colors ("roleColorsName", class rc-<name>). The palette, the roles,
 * their values, smart colors and Button modes: docs/COLORS.md.
 */
import { isObject } from './is.js';
import { TEXT_STYLES } from './layout/text-styles.js';

export const PALETTE_SIZE = 5;

/** The 5 palette slots' names, slot 1 first: the background end to the text end. */
export const PALETTE_SLOT_NAMES = Object.freeze([
  'Background end',
  'Near background',
  'Middle',
  'Near text',
  'Text end',
]);

/** The engine's palette (today's default-site look), when theme.json sets none. */
export const DEFAULT_PALETTE = Object.freeze(['#050505', '#101010', '#212121', '#cfc8b8', '#f2efe9']);

/** The role colors, lightest first: [name, label]. */
export const ROLE_COLORS = Object.freeze([
  ['lightest', 'Lightest'],
  ['light', 'Light'],
  ['accent', 'Accent'],
  ['dark', 'Dark'],
  ['darkest', 'Darkest'],
]);
export const ROLE_COLORS_NAMES = Object.freeze(ROLE_COLORS.map(([name]) => name));

/** The site role colors when theme.json picks none. */
export const DEFAULT_ROLE_COLORS = 'darkest';

const camelToKebab = (s) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/**
 * The roles, the one table every name comes from. key: JSON; css: its variable; transparent: may
 * be "transparent" (no fill); template: a template may set it (TEMPLATE_ROLES); on: the role whose color
 * it is read against (the contrast check), min: the contrast it needs (WCAG).
 */
export const ROLES = Object.freeze(
  [
    { key: 'background', label: 'Background', kind: 'fill', transparent: true, template: true },
    { key: 'text', label: 'Text', kind: 'text', template: true, on: 'background', min: 4.5 },
    { key: 'link', label: 'Link', kind: 'text', template: true, on: 'background', min: 4.5 },
    { key: 'accent', label: 'Accent', kind: 'text' },
    { key: 'button', label: 'Button', kind: 'fill', transparent: true, glass: true, template: true },
    { key: 'buttonText', label: 'Button text', kind: 'text', template: true, on: 'button', min: 4.5 },
    { key: 'line', label: 'Line', kind: 'fill', transparent: true, template: true },
    { key: 'header', label: 'Header', kind: 'fill', transparent: true },
    { key: 'headerText', label: 'Header text', kind: 'text', on: 'header', min: 4.5 },
    { key: 'curtain', label: 'Curtain', kind: 'fill' },
    { key: 'curtainText', label: 'Curtain text', kind: 'text', on: 'curtain', min: 4.5 },
  ].map((r) => ({ transparent: false, glass: false, template: false, ...r, css: `--color-${camelToKebab(r.key)}` })),
);
export const ROLE_KEYS = Object.freeze(ROLES.map((r) => r.key));
export const roleOf = (key) => ROLES.find((r) => r.key === key);

/** The roles a template may set (besides its textStyles). */
export const TEMPLATE_ROLES = Object.freeze(ROLES.filter((r) => r.template).map((r) => r.key));

/**
 * Each text style's parent role (the text styles: layout/text-styles.js TEXT_STYLES): Text, for
 * all of them; a sub-role left out follows it. Heading is a text style, not a role.
 */
export const TEXT_STYLE_PARENT = Object.freeze(Object.fromEntries(Object.keys(TEXT_STYLES).map((textStyle) => [textStyle, 'text'])));
/** The heading text styles: when set, they need 3:1 on Background (the others 4.5:1). */
export const HEADING_TEXT_STYLES = ['title', 'heading', 'subheading', 'statement'];
export const TEXT_STYLE_NAMES = Object.freeze(Object.keys(TEXT_STYLE_PARENT));

/** A text style's sub-role variable (--color-type-<text style>; left out, the text style's color is --color-text). */
export const textStyleVar = (textStyle) => `--color-type-${textStyle}`;

/**
 * The engine's role colors: each role's palette slot (a theme.json role colors overrides any). Button:
 * glass, today's pill; its text that mapping's Text, as the glass pill's was.
 */
export const ROLE_COLORS_DEFAULTS = Object.freeze({
  lightest: { background: 5, text: 1, link: 3, accent: 3, button: 'glass', buttonText: 1, line: 4, header: 5, headerText: 1, curtain: 4, curtainText: 1 },
  light: { background: 4, text: 1, link: 2, accent: 2, button: 'glass', buttonText: 1, line: 5, header: 4, headerText: 1, curtain: 5, curtainText: 1 },
  accent: { background: 3, text: 5, link: 4, accent: 4, button: 'glass', buttonText: 5, line: 2, header: 3, headerText: 5, curtain: 1, curtainText: 5 },
  dark: { background: 2, text: 5, link: 4, accent: 4, button: 'glass', buttonText: 5, line: 3, header: 1, headerText: 5, curtain: 1, curtainText: 5 },
  darkest: { background: 1, text: 5, link: 5, accent: 4, button: 'glass', buttonText: 5, line: 3, header: 2, headerText: 5, curtain: 2, curtainText: 5 },
});

/**
 * The Button role's modes (the Button widget, the Form's Send, the header's CTA: .btn): a color
 * (a palette slot or a custom hex: a solid fill), "glass" (the glass pill: the theme's Background a
 * step toward Text, see-through, blurred) or "transparent" (text only). Button text in all of them; hover
 * and pressed are the smart colors (button-hover, button-pressed), visible in each mode.
 */
export const BUTTON_MODES = Object.freeze(['color', 'glass', 'transparent']);
export const buttonModeOf = (v) => (v === 'glass' || v === 'transparent' ? v : 'color');

/**
 * Smart colors: worked out from the roles, never picked: [name, CSS (with --color-* of the
 * same element), the rule in words, CSS when the fill it depends on is "transparent"].
 */
const mix = (a, pa, b) => `color-mix(in oklab, var(${a}) ${pa}%, ${b})`;
// the glass (client/styles/_glass.scss .glass): Background a step toward Text, see-through, tinted
// by Accent; t: the tint, step: toward Text, alpha: how solid (its rest: 8, 10, 42)
const glassMix = (t, step, alpha) =>
  `color-mix(in oklab, var(--color-accent) ${t}%, color-mix(in oklab, color-mix(in oklab, var(--color-background), var(--color-text) ${step}%) ${alpha}%, transparent))`;
export const SMART = Object.freeze([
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
  { name: 'link-hover', css: mix('--color-link', 65, 'var(--color-background)'), rule: 'Link at 65% over Background' },
  { name: 'faded', css: mix('--color-text', 60, 'var(--color-background)'), rule: 'Text at 60% over Background' },
  { name: 'focus', css: 'var(--color-accent)', rule: 'Accent, as a ring outside the element' },
  { name: 'disabled', css: mix('--color-text', 35, 'var(--color-background)'), rule: 'Text at 35% over Background' },
  {
    name: 'line-hover',
    css: `color-mix(in oklab, var(--color-line), var(--color-text) 35%)`,
    rule: 'Line, mixed 35% toward Text',
    whenTransparent: 'line',
    transparent: 'transparent',
  },
  { name: 'selection', css: mix('--color-accent', 35, 'var(--color-background)'), rule: 'Accent at 35% over Background' },
  {
    name: 'header-glass',
    css: mix('--color-header', 93, 'transparent'),
    rule: 'Header, a little see-through over the page',
  },
  { name: 'field', css: `color-mix(in oklab, var(--color-background), var(--color-text) 6%)`, rule: 'Background, mixed 6% toward Text' },
].map((s) => ({ ...s, var: `--smart-${s.name}` })));

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
export const isSlot = (v) => Number.isInteger(v) && v >= 1 && v <= PALETTE_SIZE;
const isHex = (v) => typeof v === 'string' && HEX.test(v);

export const isPaletteColor = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);

/** A role's value is valid: a slot, a custom hex, or "transparent" / "glass" where the role allows it. */
export const isRoleValue = (v, transparent = false, glass = false) =>
  isSlot(v) || isHex(v) || (transparent && v === 'transparent') || (glass && v === 'glass');

/*
 * Opacity on a fill role (a Role colors' or a template entry's "opacity": { "<role>": 0-100 },
 * a whole percent; left out: 100, solid). Only the fills (Background, Button, Line, Header,
 * Curtain), never a text role; the palette stays solid #rrggbb. It applies to a color (a slot or
 * a hex): a Transparent fill and a Glass button have none. The CSS writes the color see-through
 * (roleCss); the contrast check blends it over what is behind it first (blendOver).
 */
export const OPACITY_ROLES = Object.freeze(ROLES.filter((r) => r.kind === 'fill').map((r) => r.key));
/** The fills a template entry may give an opacity (its TEMPLATE_ROLES fills). */
export const TEMPLATE_OPACITY_ROLES = Object.freeze(OPACITY_ROLES.filter((k) => TEMPLATE_ROLES.includes(k)));
export const isOpacity = (v) => Number.isInteger(v) && v >= 0 && v <= 100;

/** A role colors' or template entry's valid opacities, only those under 100: { role: percent }. */
export function opacityOf(set, keys = OPACITY_ROLES) {
  const o = isObject(set?.opacity) ? set.opacity : {};
  const out = {};
  for (const k of keys) if (isOpacity(o[k]) && o[k] < 100) out[k] = o[k];
  return out;
}

/** A role value as CSS at `pct` percent (undefined or 100: solid; no color: no opacity to give). */
export const roleCss = (v, pct) =>
  pct === undefined || pct >= 100 || v === 'transparent' || v === 'glass'
    ? valueCss(v)
    : `color-mix(in srgb, ${valueCss(v)} ${pct}%, transparent)`;

/** theme.json's palette (5 × #rrggbb), or null when it sets none or it isn't valid. */
export function ownPaletteOf(theme) {
  const p = theme?.palette;
  return Array.isArray(p) && p.length === PALETTE_SIZE && p.every(isPaletteColor)
    ? p.map((c) => c.toLowerCase())
    : null;
}

/**
 * The palette a site shows: theme.json's, else the engine's. Until a site has a palette, its
 * color.brand (Theme › Color's Brand color) stands in for slot 4, the default accent.
 */
export function paletteOf(theme) {
  const own = ownPaletteOf(theme);
  if (own) return own;
  const brand = isObject(theme?.color) ? theme.color.brand : undefined;
  const out = [...DEFAULT_PALETTE];
  if (isPaletteColor(brand)) out[3] = brand.toLowerCase();
  return out;
}

/** theme.json's palette as :root variables ([[name, value]]: only what differs from the engine's). */
export function paletteVarList(theme) {
  const p = paletteOf(theme);
  return p
    .map((c, i) => [`--palette-${i + 1}`, c])
    .filter(([, c], i) => c !== DEFAULT_PALETTE[i]);
}
export const PALETTE_VARS = Array.from({ length: PALETTE_SIZE }, (_, i) => `--palette-${i + 1}`);

/*
 * A page's own palette (its page file's "palette", the page's Style tab): 5 entries, slot 1 first,
 * each a color "#rrggbb" or null, that slot the site's (theme.json's, else the engine's). Left
 * out: all five the site's. It goes on :root for that page only: the head's
 * <style id="page-palette"> (shell/layout.js, before the scripts run) and the view's
 * data-palette, which the client puts on <html> on every page change (client/palette.js).
 */

/** A page's own palette: 5 × (#rrggbb | null), or null when it sets none (or it isn't valid). */
export function pagePaletteOf(page) {
  const p = page?.palette;
  if (!Array.isArray(p) || p.length !== PALETTE_SIZE) return null;
  if (!p.every((c) => c === null || isPaletteColor(c)) || p.every((c) => c === null)) return null;
  return p.map((c) => (c === null ? null : c.toLowerCase()));
}

/** A page's own palette as :root variables ([[name, value]], only its own slots). */
export const pagePaletteVarList = (page) =>
  (pagePaletteOf(page) || []).flatMap((c, i) => (c ? [[`--palette-${i + 1}`, c]] : []));

/** A page's own palette as the view's data-palette ('' when none): "#2a241e,,,," (empty: the site's). */
export const pagePaletteAttr = (page) => (pagePaletteOf(page) || []).map((c) => c || '').join(',');

/** Problems of a page file's "palette" (validate.js, ewcms check). */
export function checkPagePalette(v) {
  if (v === undefined) return [];
  const ok = Array.isArray(v) && v.length === PALETTE_SIZE && v.every((c) => c === null || isPaletteColor(c));
  return ok
    ? []
    : [`"palette" must be ${PALETTE_SIZE} entries, slot 1 first, each a color "#rrggbb" or null (the site's)`];
}

/** The site Role colors' name (theme.json roleColorsName, else DEFAULT_ROLE_COLORS). */
export const siteRoleColorsOf = (theme) =>
  ROLE_COLORS_NAMES.includes(theme?.roleColorsName) ? theme.roleColorsName : DEFAULT_ROLE_COLORS;

/** A Role colors' class (rc-<name>), '' for an unknown name or none. */
export const roleColorsClass = (name) => (ROLE_COLORS_NAMES.includes(name) ? `rc-${name}` : '');

/**
 * An element's classes with its role colors added (`base rc-<name>`; `base` alone when it picks
 * none: it shows its parent's). The one way a render adds it: a section, the header and its
 * phone menu.
 */
export const withRoleColors = (base, name) =>
  roleColorsClass(name) ? `${base} ${roleColorsClass(name)}` : base;

/**
 * A "roleColorsName" value's problems, one check for every kind that picks one (theme.json's site
 * theme, a section, header.json); left out is fine. Without a prefix: the caller names where.
 */
export const roleColorsProblems = (name) =>
  name === undefined || ROLE_COLORS_NAMES.includes(name)
    ? []
    : [`"roleColorsName" must be one of the role colors: ${ROLE_COLORS_NAMES.map((n) => JSON.stringify(n)).join(', ')}, not ${JSON.stringify(name)}`];

/** An item template's class: tpl-<id>, ":" and anything else not a class character as "-". */
export const templateClass = (id) =>
  `tpl-${String(id)
    .replace(/^tpl-/, '')
    .replace(/[^\w-]/g, '-')}`;

export const own = (theme, name) => {
  const t = isObject(theme?.roleColors) ? theme.roleColors[name] : undefined;
  return isObject(t) ? t : {};
};

/** The 11 roles of one role colors: its theme.json values over the engine's ({ key: slot | hex | "transparent" }). */
export function rolesOf(theme, name) {
  const set = own(theme, name);
  const out = {};
  for (const r of ROLES) {
    const v = set[r.key];
    out[r.key] = isRoleValue(v, r.transparent, r.glass) ? normal(v) : ROLE_COLORS_DEFAULTS[name][r.key];
  }
  return out;
}

const normal = (v) => (typeof v === 'string' ? v.toLowerCase() : v);

/** A role colors' (or template's) text-style sub-roles that are set: { textStyle: value }. */
export function textStyleRolesOf(set) {
  const t = isObject(set?.textStyles) ? set.textStyles : {};
  const out = {};
  for (const textStyle of TEXT_STYLE_NAMES) if (isRoleValue(t[textStyle])) out[textStyle] = normal(t[textStyle]);
  return out;
}

/**
 * A template's own sub-roles in one of the role colors, only what is set: { roles, textStyles, opacity } (none:
 * the section's roles; its parent's are never read, see copyTemplateRoles).
 */
export function templateRolesOf(theme, name, id) {
  const all = own(theme, name).templates;
  const set = isObject(all) && isObject(all[id]) ? all[id] : {};
  const roles = {};
  for (const k of TEMPLATE_ROLES)
    if (isRoleValue(set[k], roleOf(k).transparent, roleOf(k).glass)) roles[k] = normal(set[k]);
  return { roles, textStyles: textStyleRolesOf(set), opacity: opacityOf(set, TEMPLATE_OPACITY_ROLES) };
}

/**
 * A template made from another (a preset or a site template: its basedOn): the edits that copy
 * the parent's sub-roles into the new one's own entry, in each role colors that has them:
 * [[JSON pointer in theme.json, value]] ([] when there is nothing to copy). The editor applies
 * them to its theme.json (unsaved edits too) as one undo step, when it adds the template; then
 * each is its own.
 */
export function templateRoleCopies(theme, from, to) {
  if (!isObject(theme?.roleColors) || !from || !to || from === to) return [];
  const ptr = (...parts) => `/${parts.map((p) => String(p).replace(/~/g, '~0').replace(/\//g, '~1')).join('/')}`;
  return Object.entries(theme.roleColors).flatMap(([name, t]) => {
    const tpl = isObject(t) && isObject(t.templates) ? t.templates : null;
    return tpl && isObject(tpl[from]) && tpl[to] === undefined
      ? [[ptr('roleColors', name, 'templates', to), structuredClone(tpl[from])]]
      : [];
  });
}

/** A role value as CSS: a slot's var, a custom color, or transparent ("transparent"; "glass": no color of its own). */
export const valueCss = (v) =>
  v === 'transparent' || v === 'glass' ? 'transparent' : isSlot(v) ? `var(--palette-${v})` : String(v);
