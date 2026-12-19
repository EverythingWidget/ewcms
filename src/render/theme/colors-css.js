import { isObject } from '../is.js';
import { cssInStyle } from '../helpers.js';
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

export function templateIds(theme) {
  const ids = new Set();
  for (const name of ROLE_COLORS_NAMES) {
    const t = own(theme, name).templates;
    if (isObject(t)) for (const id of Object.keys(t)) ids.add(id);
  }
  return [...ids];
}

const decls = (list) => list.map(([k, v]) => `${k}: ${v}`).join('; ');

const modeSmart = (roles, all = false) =>
  SMART.filter((s) => s.whenTransparent)
    .map((s) => {
      const v = roles[s.whenTransparent];
      return [
        s.var,
        v === 'transparent' ? s.transparent : v === 'glass' && s.glass ? s.glass : s.css,
      ];
    })
    .filter(([v, css]) => all || css !== SMART.find((s) => s.var === v).css);

export const buttonTextFollows = (theme, name, set) =>
  set.buttonText === undefined &&
  set.text !== undefined &&
  own(theme, name).buttonText === undefined &&
  buttonModeOf(set.button ?? rolesOf(theme, name).button) !== 'color';

export const styleTextFollows = (theme, name, set, fill, text) =>
  set[text] === undefined &&
  set.text !== undefined &&
  own(theme, name)[text] === undefined &&
  buttonModeOf(set[fill] ?? rolesOf(theme, name)[fill]) !== 'color';

export const BUTTON_BLUR = 'var(--btn-backdrop, blur(22px) saturate(180%))';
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

export const STYLE_BUTTONS = [
  ['secondary', 'buttonSecondary', 'buttonSecondaryText'],
  ['tertiary', 'buttonTertiary', 'buttonTertiaryText'],
];
const styleButtonRules = (scopes, roles) =>
  STYLE_BUTTONS.flatMap(([style, fillKey, textKey]) => {
    const at = (el) => scopes.map((sc) => `${sc} .buttonwidget .btn.btn--${style}${el}`).join(', ');
    const fill = roles[fillKey];
    const mode = buttonModeOf(fill);
    const v = (k) => `var(${roleOf(k).css})`;
    const tint = `color-mix(in oklab, ${v(textKey)} 8%, transparent)`;
    const look =
      mode === 'glass'
        ? {
            bg: 'var(--glass-fill)',
            blur: BUTTON_BLUR,
            hover: 'var(--glass-fill-hover)',
            pressed: 'var(--glass-fill-hover)',
          }
        : mode === 'color'
          ? {
              bg: v(fillKey),
              blur: 'none',
              hover: `color-mix(in oklab, ${v(fillKey)}, ${v(textKey)} 12%)`,
              pressed: `color-mix(in oklab, ${v(fillKey)}, var(--color-background) 18%)`,
            }
          : { bg: 'transparent', blur: 'none', hover: tint, pressed: tint };
    const outline =
      style === 'secondary' && mode === 'transparent'
        ? `; box-shadow: inset 0 0 0 1px ${v(textKey)}`
        : '; box-shadow: none';
    const blur = `-webkit-backdrop-filter: ${look.blur}; backdrop-filter: ${look.blur}`;
    return [
      `${at('')} { color: ${v(textKey)} }`,
      `${at('::before')} { background: ${look.bg}${outline}; ${blur} }`,
      `${at(':hover::before')} { background: ${look.hover} }`,
      `${at(':active::before')} { background: ${look.pressed} }`,
    ];
  });

export const CHROME_ROLES = Object.freeze([
  [
    '.header, .mmenu',
    [
      ['background', 'header'],
      ['text', 'headerText'],
    ],
  ],
]);

let builds = 0;
export const colorCssBuilds = () => builds;
const cache = new WeakMap();
const NO_THEME = {};

export const roleColorsStyle = (theme) => cssInStyle(buildCss(theme));

export function roleColorsCss(theme) {
  const key = theme || NO_THEME;
  if (cache.has(key)) return cache.get(key);
  builds++;
  const css = cssInStyle(buildCss(theme));
  cache.set(key, css);
  return css;
}

function buildCss(theme) {
  const site = siteRoleColorsOf(theme);
  const sel = (name) => (name === site ? `:root, .rc-${name}` : `.rc-${name}`);
  const ids = templateIds(theme);
  const textStyleSet = new Set();
  for (const name of ROLE_COLORS_NAMES) {
    Object.keys(textStyleRolesOf(own(theme, name))).forEach((textStyle) =>
      textStyleSet.add(textStyle),
    );
    for (const id of ids)
      Object.keys(templateRolesOf(theme, name, id).textStyles).forEach((textStyle) =>
        textStyleSet.add(textStyle),
      );
  }
  const chrome = CHROME_ROLES.map(([selector]) => selector);
  const out = [
    `:root { ${decls([...DEFAULT_PALETTE.map((c, i) => [`--palette-${i + 1}`, c]), ['--accent', 'var(--color-accent)']])} }`,
    `${[':root', ...ROLE_COLORS_NAMES.map((n) => `.rc-${n}`), ...chrome, ...ids.map((id) => `.${templateClass(id)}`)].join(', ')} { ${decls(
      [...SMART.map((s) => [s.var, s.css])],
    )} }`,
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
    out.push(
      `${selector} { ${decls(map.map(([to, from]) => [roleOf(to).css, `var(${roleOf(from).css})`]))} }`,
    );
  out.push(
    `${chrome
      .join(', ')
      .split(', ')
      .map((c) => `${c}:not([class*=' rc-'])`)
      .join(', ')} { ${decls(modeSmart(rolesOf(theme, site)))} }`,
  );
  // .btn in the engine stylesheet is glass, so rules are written only when a mode differs.
  const buttonIsNotGlass =
    ROLE_COLORS_NAMES.some((n) => buttonModeOf(rolesOf(theme, n).button) !== 'glass') ||
    ids.some((id) =>
      ROLE_COLORS_NAMES.some(
        (n) => buttonModeOf(templateRolesOf(theme, n, id).roles.button ?? 'glass') !== 'glass',
      ),
    );
  if (buttonIsNotGlass)
    for (const name of [site, ...ROLE_COLORS_NAMES.filter((n) => n !== site)])
      out.push(
        ...buttonRules(
          name === site ? [':root', `.rc-${name}`] : [`.rc-${name}`],
          rolesOf(theme, name).button,
        ),
      );
  // Site first: :root matches everywhere, so a section's later rules win.
  const roleColorsOrder = [site, ...ROLE_COLORS_NAMES.filter((n) => n !== site)];
  for (const name of roleColorsOrder)
    out.push(
      ...styleButtonRules(
        name === site ? [':root', `.rc-${name}`] : [`.rc-${name}`],
        rolesOf(theme, name),
      ),
    );
  const setsFill = (t, k) => t.roles[k] !== undefined || t.opacity[k] !== undefined;
  const paints = new Set(
    ids.filter((id) =>
      ROLE_COLORS_NAMES.some((n) => setsFill(templateRolesOf(theme, n, id), 'background')),
    ),
  );
  for (const name of roleColorsOrder)
    for (const id of ids) {
      const t = templateRolesOf(theme, name, id);
      const { roles, textStyles } = t;
      const cls = templateClass(id);
      const section = rolesOf(theme, name);
      const sectionOpacity = opacityOf(own(theme, name));
      const selector = name === site ? `:root .${cls}, .rc-${name} .${cls}` : `.rc-${name} .${cls}`;
      const all = { ...rolesOf(theme, name), ...roles };
      const fill = [
        ['--item-bg', setsFill(t, 'background') ? 'var(--color-background)' : 'transparent'],
      ];
      out.push(
        `${selector} { ${decls([
          ...TEMPLATE_ROLES.map((k) => [
            roleOf(k).css,
            setsFill(t, k)
              ? roleCss(roles[k] ?? section[k], t.opacity[k] ?? sectionOpacity[k])
              : (k === 'buttonText' && buttonTextFollows(theme, name, roles)) ||
                  STYLE_BUTTONS.some(
                    ([, f, t]) => t === k && styleTextFollows(theme, name, roles, f, t),
                  )
                ? 'var(--color-text)'
                : 'inherit',
          ]),
          ...(paints.has(id) ? fill : []),
          ['color', 'var(--color-text)'],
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
      if (buttonIsNotGlass && roles.button !== undefined)
        out.push(
          ...buttonRules(
            name === site ? [`:root .${cls}`, `.rc-${name} .${cls}`] : [`.rc-${name} .${cls}`],
            roles.button,
          ),
        );
      if (STYLE_BUTTONS.some(([, f]) => roles[f] !== undefined))
        out.push(
          ...styleButtonRules(
            name === site ? [`:root .${cls}`, `.rc-${name} .${cls}`] : [`.rc-${name} .${cls}`],
            all,
          ),
        );
    }
  return out.join('\n');
}
