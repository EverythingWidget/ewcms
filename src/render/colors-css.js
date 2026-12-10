import { isObject } from './is.js';
import {
  DEFAULT_PALETTE,
  ROLE_COLORS_NAMES,
  ROLES,
  roleOf,
  TEMPLATE_ROLES,
  textStyleVar,
  buttonModeOf,
  SMART,
  opacityOf,
  roleCss,
  siteRoleColorsOf,
  templateClass,
  own,
  rolesOf,
  textStyleRolesOf,
  templateRolesOf,
  valueCss,
} from './colors-model.js';

/** The template ids any theme sets sub-roles for. */
export function templateIds(theme) {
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
export const buttonTextFollows = (theme, name, set) =>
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
 *   …, .tpl-<id> { --smart-… }             the smart colors, worked out on each element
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
