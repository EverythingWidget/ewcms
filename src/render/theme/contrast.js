import { isObject } from '../is.js';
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
import { templateIds, buttonTextFollows, styleTextFollows, STYLE_BUTTONS } from './colors-css.js';

const rgbOf = (hex) => {
  const h = hex.slice(1);
  const f = h.length === 3 ? [...h].map((c) => c + c) : h.match(/../g);
  return f.map((x) => parseInt(x, 16));
};
// WCAG relative luminance, in sRGB.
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

const hexOf = (v, palette) =>
  v === 'transparent' || v === 'glass' ? null : isSlot(v) ? palette[v - 1] : v;

// sRGB source-over, as the browser composites a translucent color.
export function blendOver(hex, pct, behind) {
  if (!hex) return null;
  const c = rgbOf(hex);
  if (pct === undefined || pct >= 100)
    return `#${c.map((x) => x.toString(16).padStart(2, '0')).join('')}`;
  if (!behind) return null;
  const b = rgbOf(behind);
  const a = pct / 100;
  return `#${c
    .map((x, i) =>
      Math.round(a * x + (1 - a) * b[i])
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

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
    buttonSecondary: at('buttonSecondary', background) ?? background,
    buttonTertiary: at('buttonTertiary', background) ?? background,
    line: line === undefined ? null : line,
    header: at('header', site) ?? site,
    curtain: at('curtain', site) ?? null,
  };
}

export const LINE_CONTRAST = Object.freeze({ key: 'line', on: 'background', min: 3 });

export function contrastResults(theme, name, { template = null } = {}) {
  const palette = paletteOf(theme);
  const site = siteRoleColorsOf(theme);
  const siteRoles = rolesOf(theme, site);
  const siteOpacity = opacityOf(own(theme, site));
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
    for (const [, f, tx] of STYLE_BUTTONS)
      if (styleTextFollows(theme, name, t.roles, f, tx)) set[tx] = set.text;
    const shows = background !== undefined || t.opacity.background !== undefined;
    const top = { ...opacity, ...t.opacity };
    if (!shows) delete top.background;
    raw = { ...roles, ...set, ...(shows ? { background: background ?? roles.background } : {}) };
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
    out.push({
      key,
      on,
      fg: fgHex,
      bg,
      ratio,
      min,
      pass,
      seeThrough: seen[on] !== undefined,
      ...extra,
    });
  };
  for (const r of ROLES) if (r.on) result(r.key, hexOf(raw[r.key], palette), r.on, r.min);
  // Decorative: reported, not a failure.
  result('line', fills.line, 'background', LINE_CONTRAST.min, {
    seeThrough: seen.line !== undefined || seen.background !== undefined,
    hint: true,
  });
  for (const [textStyle, v] of Object.entries(textStyles))
    result(
      `textStyles.${textStyle}`,
      hexOf(v, palette),
      'background',
      HEADING_TEXT_STYLES.includes(textStyle) ? 3 : 4.5,
      { textStyle },
    );
  return out;
}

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
      for (const [, f, tx] of STYLE_BUTTONS)
        if (styleTextFollows(theme, name, t.roles, f, tx)) sets.push(tx);
      const checked = (c) => c.textStyle || shows || sets.includes(c.key) || sets.includes(c.on);
      say(
        `${where}.templates.${id}`,
        contrastResults(theme, name, { template: id }).filter(checked),
      );
    }
  }
  return out;
}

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
