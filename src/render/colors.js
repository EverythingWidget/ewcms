/**
 * The site's colors: one palette of 5 colors and 5 role colors that give them jobs (roles).
 * content/theme.json:
 *
 *   {
 *     "palette": ["#050505", "#101010", "#212121", "#cfc8b8", "#f2efe9"],
 *     "roleColors": {
 *       "dark": {
 *         "background": 2, "text": 5, "link": "#c9a27a", "button": "transparent",
 *         "textStyles": { "label": 4 },
 *         "templates": { "preset:card": { "background": 3 }, "tpl-pmor": { "text": 4 } }
 *       }
 *     },
 *     "roleColorsName": "darkest"
 *   }
 *
 *   palette       5 × #rrggbb (--palette-1 … --palette-5): Background end, Near background,
 *                 Middle, Near text, Text end
 *   roleColors   per theme (ROLE_COLORS_NAMES), only what differs from ROLE_COLORS_DEFAULTS. A role's
 *                 value: a palette slot 1-5, a custom color (#rgb or #rrggbb: it doesn't follow
 *                 the palette) or "transparent" (fill roles only: no fill). Button also
 *                 takes "glass" (the engine's glass pill, its default): see BUTTON_MODES
 *     textStyles  sub-roles: one text style's color (Title, Heading, …; left out, it follows Text)
 *     templates   sub-roles of an item template (its id, as a List's config.template: "preset:card",
 *                 "tpl-…"): TEMPLATE_ROLES and textStyles; left out, the section's roles. A template
 *                 is its own thing: one made from another gets a copy of its sub-roles once
 *                 (templateRoleCopies, when it is added), basedOn is only a note
 *   roleColorsName    the site role colors: the page, the chrome and every section that picks none
 *
 * Sections (page and footer) and header.json pick one of the role colors with "roleColorsName" (class rc-<name>).
 * Everything else (hover, pressed, faded, focus, …) is a smart color (SMART), worked out from the
 * roles in CSS, never picked. All of it is one static <style id="role-colors"> in the head
 * (shell/layout.js); theme.json's palette is on :root:root (theme.js themeVarList), so a palette
 * edit swaps 5 values and everything follows.
 */
import { isObject } from './is.js';
import { isTemplateRef } from './files.js';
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

/** camelCase → kebab-case (buttonText → button-text). */
const kebab = (s) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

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
  ].map((r) => ({ transparent: false, glass: false, template: false, ...r, css: `--color-${kebab(r.key)}` })),
);
export const ROLE_KEYS = Object.freeze(ROLES.map((r) => r.key));
const roleOf = (key) => ROLES.find((r) => r.key === key);

/** The roles a template may set (besides its textStyles). */
export const TEMPLATE_ROLES = Object.freeze(ROLES.filter((r) => r.template).map((r) => r.key));

/**
 * Each text style's parent role (the text styles: layout/text-styles.js TEXT_STYLES): Text, for
 * all of them; a sub-role left out follows it. Heading is a text style, not a role.
 */
export const TEXT_STYLE_PARENT = Object.freeze(Object.fromEntries(Object.keys(TEXT_STYLES).map((textStyle) => [textStyle, 'text'])));
/** The heading text styles: when set, they need 3:1 on Background (the others 4.5:1). */
const HEADING_TEXT_STYLES = ['title', 'heading', 'subheading', 'statement'];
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
/** A Button value's mode: "glass", "transparent" or "color". */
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
const isSlot = (v) => Number.isInteger(v) && v >= 1 && v <= PALETTE_SIZE;
const isHex = (v) => typeof v === 'string' && HEX.test(v);

/** A palette color: #rrggbb. */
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
/** An opacity: a whole percent 0-100. */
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

/** Leftover pre-rename keys: problems (ewcms check fails) that name the new keys. */
export const leftoverRoleColorsProblems = (d, where = '') => {
  const at = where ? `${where}: ` : '';
  const out = [];
  if (d.colorThemes !== undefined)
    out.push(
      `${at}"colorThemes" is gone: it is "roleColors" now (the Role colors mappings in Theme › Color). Rename "colorThemes" to "roleColors".`,
    );
  if (d.colorTheme !== undefined)
    out.push(
      `${at}"colorTheme" is gone: it is "roleColorsName" now (which Role colors the site, a section or the header uses, in Theme › Color). Rename "colorTheme" to "roleColorsName".`,
    );
  return out;
};

/** An item template's class: tpl-<id>, ":" and anything else not a class character as "-". */
export const templateClass = (id) =>
  `tpl-${String(id)
    .replace(/^tpl-/, '')
    .replace(/[^\w-]/g, '-')}`;

const own = (theme, name) => {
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

/** The template ids any theme sets sub-roles for. */
function templateIds(theme) {
  const ids = new Set();
  for (const name of ROLE_COLORS_NAMES) {
    const t = own(theme, name).templates;
    if (isObject(t)) for (const id of Object.keys(t)) ids.add(id);
  }
  return [...ids];
}

const decls = (list) => list.map(([k, v]) => `${k}: ${v}`).join('; ');

/**
 * The smart colors that depend on a fill's mode ("transparent", Button's "glass"), for these roles:
 * [[var, css]]; only the ones a mode changes, unless `all` (a template: over its section's).
 */
const modeSmart = (roles, all = false) =>
  SMART.filter((s) => s.whenTransparent)
    .map((s) => {
      const v = roles[s.whenTransparent];
      return [s.var, v === 'transparent' ? s.transparent : v === 'glass' && s.glass ? s.glass : s.css];
    })
    .filter(([v, css]) => all || css !== SMART.find((s) => s.var === v).css);

/**
 * A template that sets Text but no Button text, in a role colors whose Button text is the default and
 * whose button is glass or transparent (it shows the template's text): its Button text follows its Text,
 * as the glass pill's text always did.
 */
const buttonTextFollows = (theme, name, set) =>
  set.buttonText === undefined &&
  set.text !== undefined &&
  own(theme, name).buttonText === undefined &&
  buttonModeOf(set.button ?? rolesOf(theme, name).button) !== 'color';

// the glass pill's blur (client/styles/_glass.scss .btn::before): a site's --btn-backdrop, else this
export const BUTTON_BLUR = 'var(--btn-backdrop, blur(22px) saturate(180%))';
/**
 * The button rules for the roles' Button under `scope` (selectors; '' for none): its fill and blur
 * at rest (glass: the .glass fill; a color: Button; transparent: no fill), hover and pressed the smart
 * colors. Only written when some role colors or template's Button is not glass (the engine's .btn is
 * the glass pill): then each role colors says its own, so a section's wins over the site's.
 */
const buttonRules = (scopes, v) => {
  const at = (el) => scopes.map((sc) => `${sc} ${el}`).join(', ');
  const glass = buttonModeOf(v) === 'glass';
  const fill = glass ? 'var(--glass-fill)' : 'var(--color-button)';
  const blur = glass ? BUTTON_BLUR : 'none';
  return [
    `${at('.btn::before')} { background: ${fill}; -webkit-backdrop-filter: ${blur}; backdrop-filter: ${blur} }`,
    `${at('.btn:hover::before')} { background: var(--smart-button-hover) }`,
    `${at('.btn:active::before')} { background: var(--smart-button-pressed) }`,
  ];
};

/**
 * Old token names (a site's own CSS, tokens.scss) as aliases of the roles and smart colors,
 * set wherever a role colors is: a site's tokens.scss value still wins on :root. [[name, css]]
 */
const faded = (n) => `color-mix(in oklab, var(--color-text) ${n}%, var(--color-background))`;
const toward = (n) => `color-mix(in oklab, var(--color-background), var(--color-text) ${n}%)`;
export const TOKEN_ALIASES = Object.freeze([
  ['--bg', 'var(--color-background)'],
  ['--bg-2', 'var(--color-curtain)'],
  ['--fg', 'var(--color-text)'],
  ['--muted', 'var(--smart-faded)'],
  ['--faint', 'var(--smart-disabled)'],
  ['--solid-faint', 'var(--smart-faded)'],
  ['--soft', faded(78)],
  ['--line', 'var(--color-line)'],
  ['--brand', 'var(--color-accent)'],
  ['--on-fg', 'var(--color-background)'],
  ['--solid-card', toward(12)],
  ['--solid-card-peek', toward(18)],
  ['--header-fill', 'var(--smart-header-glass)'],
  ['--hover-fill', 'color-mix(in oklab, var(--color-text) 8%, transparent)'],
  ['--hover-fill-soft', 'color-mix(in oklab, var(--color-text) 7%, transparent)'],
  ['--open-fill', toward(16)],
]);

/** Color tokens retired (no alias): each color is its role's or smart color's now. */
export const RETIRED_COLOR_TOKENS = Object.freeze([
  '--btn-bg',
  '--btn-fg',
  '--btn-hover-bg',
  '--btn-hover-fg',
  '--nav-active-bg',
  '--nav-active-fg',
  '--menu-active-fg',
  '--selection-bg',
  '--selection-fg',
  '--skip-link-bg',
  '--skip-link-fg',
  '--tag-border-color',
]);

/** A list item's fill, once a site token: each item sets its own now (src/widgets/list/style.scss). */
const ITEM_FILL_TOKENS = ['--item-bg', '--item-bg-hover'];

/**
 * The color tokens a site's tokens.scss may still set that color nothing of the engine (ewcms
 * check warns): the aliases, the retired ones, the item fill and the old --type-<text style>-color.
 */
export const isOldColorToken = (name) =>
  TOKEN_ALIASES.some(([alias]) => alias === name) ||
  RETIRED_COLOR_TOKENS.includes(name) ||
  ITEM_FILL_TOKENS.includes(name) ||
  /^--type-[a-z]+-color$/.test(name);

/**
 * The chrome that re-sets Background and Text to its own roles (the header and the phone menu:
 * Header, Header text), so everything in it, smart colors too, follows them.
 */
export const CHROME_ROLES = Object.freeze([['.header, .mmenu', [['background', 'header'], ['text', 'headerText']]]]);

let builds = 0;
/** How many times roleColorsCss built its CSS (a test guards it is once per theme). */
export const colorCssBuilds = () => builds;
const cache = new WeakMap();
const NO_THEME = {};

/**
 * The role colors as one static stylesheet ('' never: the engine's always apply), as the page
 * head writes it in <style id="role-colors"> ("<" escaped: it can't end the element). Not cached:
 * the editor's theme.json changes in place (roleColorsCss caches it per object).
 */
export const roleColorsStyle = (theme) => buildCss(theme).replace(/</g, '\\3c ');

/**
 * The role colors as one static stylesheet ('' never: the engine's always apply):
 *   :root { --palette-n }                  the engine's palette (theme.json's is :root:root)
 *   :root, .rc-<name> { … }               each role colors' roles (and its set sub-roles)
 *   …, .tpl-<id> { --smart-…; aliases }    the smart colors, worked out on each element
 *   .rc-<name> .tpl-<id> { … }            a template's sub-roles inside one of the role colors
 * Built once per theme.json object.
 */
export function roleColorsCss(theme) {
  const key = theme || NO_THEME;
  if (cache.has(key)) return cache.get(key);
  builds++;
  const css = buildCss(theme).replace(/</g, '\\3c ');
  cache.set(key, css);
  return css;
}

function buildCss(theme) {
  const site = siteRoleColorsOf(theme);
  const sel = (name) => (name === site ? `:root, .rc-${name}` : `.rc-${name}`);
  const ids = templateIds(theme);
  // a text style set in any theme or template: the others reset it, so it follows its parent
  const textStyleSet = new Set();
  for (const name of ROLE_COLORS_NAMES) {
    Object.keys(textStyleRolesOf(own(theme, name))).forEach((textStyle) => textStyleSet.add(textStyle));
    for (const id of ids)
      Object.keys(templateRolesOf(theme, name, id).textStyles).forEach((textStyle) =>
        textStyleSet.add(textStyle),
      );
  }
  const chrome = CHROME_ROLES.map(([selector]) => selector);
  const out = [
    // the album glow (--accent: client/theme.js tweens it; a theme's tokens.scss may set it) is
    // the site theme's Accent until an album sets its own
    `:root { ${decls([...DEFAULT_PALETTE.map((c, i) => [`--palette-${i + 1}`, c]), ['--accent', 'var(--color-accent)']])} }`,
    `${[':root', ...ROLE_COLORS_NAMES.map((n) => `.rc-${n}`), ...chrome, ...ids.map((id) => `.${templateClass(id)}`)].join(', ')} { ${decls([
      ...SMART.map((s) => [s.var, s.css]),
      ...TOKEN_ALIASES,
    ])} }`,
  ];
  for (const name of ROLE_COLORS_NAMES) {
    const roles = rolesOf(theme, name);
    const textStyles = textStyleRolesOf(own(theme, name));
    const opacity = opacityOf(own(theme, name));
    out.push(
      `${sel(name)} { ${decls([
        ...ROLES.map((r) => [r.css, roleCss(roles[r.key], opacity[r.key])]),
        ...[...textStyleSet].map((textStyle) => [
          textStyleVar(textStyle),
          textStyles[textStyle] !== undefined ? valueCss(textStyles[textStyle]) : 'initial',
        ]),
        ...modeSmart(roles),
      ])} }`,
    );
  }
  for (const [selector, map] of CHROME_ROLES)
    out.push(`${selector} { ${decls(map.map(([to, from]) => [roleOf(to).css, `var(${roleOf(from).css})`]))} }`);
  // the chrome works its smart colors out again (its own Background, Text): with the site
  // theme's fill modes, where the header picks no theme of its own
  out.push(
    `${chrome
      .join(', ')
      .split(', ')
      .map((c) => `${c}:not([class*=' rc-'])`)
      .join(', ')} { ${decls(modeSmart(rolesOf(theme, site)))} }`,
  );
  // buttons: the engine's .btn is the glass pill; another mode anywhere: each role colors says its own
  const anyButton =
    ROLE_COLORS_NAMES.some((n) => buttonModeOf(rolesOf(theme, n).button) !== 'glass') ||
    ids.some((id) => ROLE_COLORS_NAMES.some((n) => buttonModeOf(templateRolesOf(theme, n, id).roles.button ?? 'glass') !== 'glass'));
  if (anyButton)
    for (const name of [site, ...ROLE_COLORS_NAMES.filter((n) => n !== site)])
      out.push(...buttonRules(name === site ? [':root', `.rc-${name}`] : [`.rc-${name}`], rolesOf(theme, name).button));
  // templates: after the role colors; the site's first (it matches everywhere, as :root),
  // so a section's role colors wins inside it. A role a template leaves out in a role colors: inherit.
  const order = [site, ...ROLE_COLORS_NAMES.filter((n) => n !== site)];
  // the templates that set a Background (or its opacity) in some role colors
  const setsFill = (t, k) => t.roles[k] !== undefined || t.opacity[k] !== undefined;
  const paints = new Set(
    ids.filter((id) => ROLE_COLORS_NAMES.some((n) => setsFill(templateRolesOf(theme, n, id), 'background'))),
  );
  for (const name of order)
    for (const id of ids) {
      const t = templateRolesOf(theme, name, id);
      const { roles, textStyles } = t;
      const cls = templateClass(id);
      // a fill's color or opacity it sets: the other from the section's (its own opacity
      // left out follows the section's, as its color does)
      const section = rolesOf(theme, name);
      const sectionOpacity = opacityOf(own(theme, name));
      const selector =
        name === site ? `:root .${cls}, .rc-${name} .${cls}` : `.rc-${name} .${cls}`;
      const all = { ...rolesOf(theme, name), ...roles };
      // its item paints a Background it sets (its one fill; "transparent": see-through); a role colors
      // where it sets none: none (over the site role colors' rule, which matches everywhere). Hover:
      // .li's, the same fill
      const fill = [['--item-bg', setsFill(t, 'background') ? 'var(--color-background)' : 'transparent']];
      out.push(
        `${selector} { ${decls([
          ...TEMPLATE_ROLES.map((k) => [
            roleOf(k).css,
            setsFill(t, k)
              ? roleCss(roles[k] ?? section[k], t.opacity[k] ?? sectionOpacity[k])
              : k === 'buttonText' && buttonTextFollows(theme, name, roles)
                ? 'var(--color-text)'
                : 'inherit',
          ]),
          ...(paints.has(id) ? fill : []),
          ['color', 'var(--color-text)'],
          // a text style it leaves out: its own Text when it sets one (over the section's text
          // style, as the editor shows it), else the section's
          ...[...textStyleSet].map((textStyle) => [
            textStyleVar(textStyle),
            textStyles[textStyle] !== undefined
              ? valueCss(textStyles[textStyle])
              : roles.text !== undefined
                ? 'var(--color-text)'
                : 'inherit',
          ]),
          ...modeSmart(all, true),
        ])} }`,
      );
      if (anyButton && roles.button !== undefined)
        out.push(...buttonRules(name === site ? [`:root .${cls}`, `.rc-${name} .${cls}`] : [`.rc-${name} .${cls}`], roles.button));
    }
  return out.join('\n');
}

/* ---------- the check: shape errors, contrast warnings ---------- */

const show = (v) => JSON.stringify(v);
const SLOT_TEXT = `a palette slot 1-${PALETTE_SIZE} or a color "#rrggbb"`;

function checkValue(where, v, transparent, glass = false) {
  if (isRoleValue(v, transparent, glass)) return [];
  // "none" was renamed "transparent": a leftover one says so
  if (v === 'none')
    return [
      transparent
        ? `"${where}" is "none": use "transparent" (no fill; "none" was renamed)`
        : `"${where}" can't be "none" (now "transparent"): only a fill can be transparent (Background, Button, Line, Header)`,
    ];
  if (v === 'transparent')
    return [`"${where}" can't be "transparent": only a fill can (Background, Button, Line, Header)`];
  if (v === 'glass') return [`"${where}" can't be "glass": only Button can`];
  const more = [glass && '"glass"', transparent && '"transparent"'].filter(Boolean).join(', ');
  return [`"${where}" must be ${SLOT_TEXT}${more ? `, ${more}` : ''}, not ${show(v)}`];
}

function checkTextStyles(where, t) {
  if (t === undefined) return [];
  if (!isObject(t)) return [`"${where}" must be an object of text styles { ${TEXT_STYLE_NAMES.join(', ')} }`];
  return Object.entries(t).flatMap(([textStyle, v]) =>
    TEXT_STYLE_NAMES.includes(textStyle)
      ? checkValue(`${where}.${textStyle}`, v, false)
      : [`"${where}.${textStyle}" is not a text style (${TEXT_STYLE_NAMES.join(', ')})`],
  );
}


/** A role colors' or template entry's "opacity": { fill role: whole percent 0-100 }. */
function checkOpacity(where, o, keys) {
  const text = `{ "<role>": 0-100 } (a whole percent; the fills ${keys.join(', ')})`;
  if (!isObject(o)) return [`"${where}" must be an object ${text}`];
  return Object.entries(o).flatMap(([k, v]) => {
    if (!keys.includes(k))
      return [
        roleOf(k)
          ? `"${where}.${k}": only a fill can have an opacity (${keys.join(', ')}), not ${roleOf(k).label}`
          : `"${where}.${k}" is not a role with an opacity (${keys.join(', ')})`,
      ];
    return isOpacity(v) ? [] : [`"${where}.${k}" must be a whole percent 0-100, not ${show(v)}`];
  });
}

function checkRoles(where, t, keys, extra) {
  if (!isObject(t)) return [`"${where}" must be an object of roles`];
  return Object.entries(t).flatMap(([k, v]) => {
    if (k === 'textStyles') return checkTextStyles(`${where}.textStyles`, v);
    if (k === 'opacity')
      return checkOpacity(`${where}.opacity`, v, OPACITY_ROLES.filter((r) => keys.includes(r)));
    if (k === 'templates' && extra.includes('templates')) {
      if (!isObject(v)) return [`"${where}.templates" must be an object { "<template id>": { … } }`];
      return Object.entries(v).flatMap(([id, s]) =>
        isTemplateRef(id)
          ? checkRoles(`${where}.templates.${id}`, s, TEMPLATE_ROLES, ['textStyles'])
          : [`"${where}.templates.${id}" is not a template id ("preset:card", "tpl-…")`],
      );
    }
    if (k === 'heading')
      return [
        `"${where}.heading" is not a role any more: Heading is a text style ("${where}.textStyles": { "heading": … }, as Title, Subheading and Statement); left out, a text style follows Text`,
      ];
    if (!keys.includes(k)) return [`"${where}.${k}" is not a role (${[...keys, ...extra, 'opacity'].join(', ')})`];
    return checkValue(`${where}.${k}`, v, roleOf(k).transparent, roleOf(k).glass);
  });
}

/** Problems of theme.json's palette, roleColors and roleColorsName (validate.js, ewcms check). */
export function checkColors(d) {
  const out = leftoverRoleColorsProblems(d);
  if (d.palette !== undefined && !ownPaletteOf(d))
    out.push(`"palette" must be ${PALETTE_SIZE} colors "#rrggbb", slot 1 first`);
  out.push(...roleColorsProblems(d.roleColorsName));
  if (d.roleColors === undefined) return out;
  if (!isObject(d.roleColors))
    return [...out, `"roleColors" must be an object { ${ROLE_COLORS_NAMES.join(', ')} }`];
  for (const [name, t] of Object.entries(d.roleColors))
    out.push(
      ...(ROLE_COLORS_NAMES.includes(name)
        ? checkRoles(`roleColors.${name}`, t, ROLE_KEYS, ['textStyles', 'templates'])
        : [`"roleColors.${name}" is not one of the role colors (${ROLE_COLORS_NAMES.join(', ')})`]),
    );
  return out;
}

/** #rgb / #rrggbb → [r, g, b] 0-255. */
const rgbOf = (hex) => {
  const h = hex.slice(1);
  const f = h.length === 3 ? [...h].map((c) => c + c) : h.match(/../g);
  return f.map((x) => parseInt(x, 16));
};
const lum = (hex) => {
  const [r, g, b] = rgbOf(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** The WCAG contrast ratio of two colors (#rgb / #rrggbb). */
export const contrastOf = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

const hexOf = (v, palette) => (v === 'transparent' || v === 'glass' ? null : isSlot(v) ? palette[v - 1] : v);

/**
 * A color at `pct` percent over what is behind it, as the browser composites it (in sRGB):
 * pct × color + (1 − pct) × behind, as "#rrggbb". Solid (undefined or 100): the color itself;
 * see-through over nothing known (null: an image, the page behind the site's Background): null.
 */
export function blendOver(hex, pct, behind) {
  if (!hex) return null;
  const c = rgbOf(hex);
  if (pct === undefined || pct >= 100) return `#${c.map((x) => x.toString(16).padStart(2, '0')).join('')}`;
  if (!behind) return null;
  const b = rgbOf(behind);
  const a = pct / 100;
  return `#${c.map((x, i) => Math.round(a * x + (1 - a) * b[i]).toString(16).padStart(2, '0')).join('')}`;
}

/**
 * The fills as they render, see-through ones blended over what is behind them: { background,
 * button, line, header, curtain } as "#rrggbb", null when it can't be known. raw: the role values,
 * opacity: their percents, behind: what is under the Background (null for the site role colors:
 * the page behind it, the browser's canvas or a page's backdrop image, isn't known), site: the
 * site's Background as it renders (under the header and the curtain).
 */
function fillsOf(raw, opacity, palette, behind, site) {
  const at = (k, under) => {
    const hex = hexOf(raw[k], palette);
    return hex ? blendOver(hex, opacity[k], under) : undefined;
  };
  const background = at('background', behind) ?? behind;
  const line = at('line', background);
  return {
    background,
    button: at('button', background) ?? background,
    line: line === undefined ? null : line,
    header: at('header', site) ?? site,
    curtain: at('curtain', site) ?? null,
  };
}

/** Line against its Background: 3:1 (WCAG 1.4.11, a rule or border that must be seen); the editor shows it, the check doesn't warn. */
export const LINE_CONTRAST = Object.freeze({ key: 'line', on: 'background', min: 3 });

/**
 * A Role colors' contrast results, or a template's inside it (`template`): one per text role
 * read against a fill (ROLES' on, min) and Line against Background, each { key, on, fg, bg,
 * ratio, min, pass, seeThrough }. fg, bg as they render ("#rrggbb"): a see-through fill blended
 * over what is behind it first; ratio null (not checked) when either can't be known (a
 * Transparent Line; a see-through Background over an image). A template's Background, when it
 * sets one, is its items' one fill ("transparent": its text is read against the section's).
 * textStyles: the text styles set, each { textStyle, … } against Background.
 */
export function contrastResults(theme, name, { template = null } = {}) {
  const palette = paletteOf(theme);
  const site = siteRoleColorsOf(theme);
  const siteRoles = rolesOf(theme, site);
  const siteOpacity = opacityOf(own(theme, site));
  // the site's own Background (null when it is see-through or Transparent: what is behind the
  // page isn't known) is what its Header and Curtain sit over
  const siteOwnBg = fillsOf(siteRoles, siteOpacity, palette, null, null).background;
  const siteFills = fillsOf(siteRoles, siteOpacity, palette, null, siteOwnBg);
  const siteBg = siteFills.background;
  const roles = rolesOf(theme, name);
  const opacity = opacityOf(own(theme, name));
  let fills = name === site ? siteFills : fillsOf(roles, opacity, palette, siteBg, siteBg);
  let raw = roles;
  let textStyles = textStyleRolesOf(own(theme, name));
  let seen = { ...opacity };
  if (template) {
    const t = templateRolesOf(theme, name, template);
    const { background, ...set } = t.roles;
    if (buttonTextFollows(theme, name, t.roles)) set.buttonText = set.text;
    const shows = background !== undefined || t.opacity.background !== undefined;
    const top = { ...opacity, ...t.opacity };
    if (!shows) delete top.background;
    raw = { ...roles, ...set, ...(shows ? { background: background ?? roles.background } : {}) };
    // its Background over the section's; the rest over its own (or the section's) Background
    const tf = fillsOf(raw, top, palette, fills.background, siteBg);
    fills = { ...tf, background: shows ? tf.background : fills.background };
    textStyles = t.textStyles;
    seen = top;
  }
  const out = [];
  const result = (key, fgHex, on, min, extra = {}) => {
    const bg = fills[on];
    const ratio = fgHex && bg ? contrastOf(fgHex, bg) : null;
    const pass = ratio === null ? null : ratio >= min;
    out.push({ key, on, fg: fgHex, bg, ratio, min, pass, seeThrough: seen[on] !== undefined, ...extra });
  };
  for (const r of ROLES) if (r.on) result(r.key, hexOf(raw[r.key], palette), r.on, r.min);
  // Line is decorative: its ratio is a hint (hint: true), never a warning or a fail
  result('line', fills.line, 'background', LINE_CONTRAST.min, {
    seeThrough: seen.line !== undefined || seen.background !== undefined,
    hint: true,
  });
  for (const [textStyle, v] of Object.entries(textStyles))
    result(`textStyles.${textStyle}`, hexOf(v, palette), 'background', HEADING_TEXT_STYLES.includes(textStyle) ? 3 : 4.5, { textStyle });
  return out;
}

/**
 * Contrast warnings (ewcms check): per theme, each text color against the fill that renders
 * under it (a template's, the section's, the site theme's: "transparent" is see-through; a fill
 * with an opacity is blended over what is behind it first). WCAG 4.5:1, 3:1 for the heading text
 * styles. Only once a site has its own palette or role colors. A template is checked for what
 * it sets (all its text when it sets a Background: its items' one fill), not for what it leaves
 * to the section.
 */
export function contrastWarnings(theme) {
  if (!ownPaletteOf(theme) && !isObject(theme?.roleColors)) return [];
  const out = [];
  const label = (k) => roleOf(k)?.label || k;
  const say = (where, list) => {
    for (const c of list) {
      if (c.pass !== false || c.key === 'line') continue;
      out.push(
        c.textStyle
          ? `${where}: the ${c.textStyle} text style on Background has contrast ${c.ratio.toFixed(1)}:1 (needs ${c.min}:1)`
          : `${where}: ${label(c.key)} on ${label(c.on)} has contrast ${c.ratio.toFixed(1)}:1 (needs ${c.min}:1)`,
      );
    }
  };
  for (const name of ROLE_COLORS_NAMES) {
    const where = `roleColors.${name}`;
    say(where, contrastResults(theme, name));
    for (const id of templateIds(theme)) {
      const t = templateRolesOf(theme, name, id);
      const sets = [...Object.keys(t.roles), ...Object.keys(t.opacity)];
      if (!sets.length && !Object.keys(t.textStyles).length) continue;
      const shows = sets.includes('background');
      if (buttonTextFollows(theme, name, t.roles)) sets.push('buttonText');
      // what it sets: a text role, or the fill a text role is read against
      const checked = (c) => c.textStyle || shows || sets.includes(c.key) || sets.includes(c.on);
      say(`${where}.templates.${id}`, contrastResults(theme, name, { template: id }).filter(checked));
    }
  }
  return out;
}
