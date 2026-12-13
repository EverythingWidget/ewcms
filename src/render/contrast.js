import { isObject } from './is.js';
import {
  ROLE_COLORS_NAMES,
  ROLES,
  roleOf,
  HEADING_TEXT_STYLES,
  isSlot,
  opacityOf,
  ownPaletteOf,
  paletteOf,
  siteRoleColorsOf,
  own,
  rolesOf,
  textStyleRolesOf,
  templateRolesOf,
} from './colors-model.js';
import { templateIds, buttonTextFollows } from './colors-css.js';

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
export function contrastWarnings(theme, used = null) {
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
  // only the role-colour sets something uses, when the caller knows them (#157)
  for (const name of ROLE_COLORS_NAMES) {
    if (used && !used.has(name)) continue;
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

/**
 * The role-colour sets a site uses (#157): the site's own (theme.json roleColorsName), and every
 * "roleColorsName" in its content files (the header, and sections of pages, the footer, synced
 * sections and templates). files: the parsed content files.
 */
export function usedRoleColors(theme, files = []) {
  const used = new Set([siteRoleColorsOf(theme)]);
  const visit = (v) => {
    if (Array.isArray(v)) v.forEach(visit);
    else if (isObject(v)) {
      if (ROLE_COLORS_NAMES.includes(v.roleColorsName)) used.add(v.roleColorsName);
      Object.values(v).forEach(visit);
    }
  };
  files.forEach(visit);
  return used;
}
