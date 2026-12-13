import { isObject } from './is.js';
import { isTemplateRef } from './files.js';
import {
  PALETTE_SIZE,
  ROLE_COLORS_NAMES,
  ROLE_KEYS,
  roleOf,
  TEMPLATE_ROLES,
  TEXT_STYLE_NAMES,
  isRoleValue,
  OPACITY_ROLES,
  isOpacity,
  ownPaletteOf,
  roleColorsProblems,
} from './colors-model.js';

/* ---------- the check: shape errors, contrast warnings ---------- */

const show = (v) => JSON.stringify(v);
const SLOT_TEXT = `a palette slot 1-${PALETTE_SIZE} or a color "#rrggbb"`;

function checkValue(where, v, transparent, glass = false) {
  if (isRoleValue(v, transparent, glass)) return [];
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
    if (!keys.includes(k)) return [`"${where}.${k}" is not a role (${[...keys, ...extra, 'opacity'].join(', ')})`];
    return checkValue(`${where}.${k}`, v, roleOf(k).transparent, roleOf(k).glass);
  });
}

/** Problems of theme.json's palette, roleColors and roleColorsName (validate.js, ewcms check). */
export function checkColors(d) {
  const out = [];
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

export {
  PALETTE_SIZE,
  PALETTE_SLOT_NAMES,
  DEFAULT_PALETTE,
  ROLE_COLORS,
  ROLE_COLORS_NAMES,
  DEFAULT_ROLE_COLORS,
  ROLES,
  ROLE_KEYS,
  TEMPLATE_ROLES,
  TEXT_STYLE_PARENT,
  TEXT_STYLE_NAMES,
  textStyleVar,
  ROLE_COLORS_DEFAULTS,
  BUTTON_MODES,
  buttonModeOf,
  SMART,
  isPaletteColor,
  isRoleValue,
  OPACITY_ROLES,
  TEMPLATE_OPACITY_ROLES,
  isOpacity,
  opacityOf,
  roleCss,
  ownPaletteOf,
  paletteOf,
  paletteVarList,
  PALETTE_VARS,
  pagePaletteOf,
  pagePaletteVarList,
  pagePaletteAttr,
  checkPagePalette,
  siteRoleColorsOf,
  roleColorsClass,
  withRoleColors,
  roleColorsProblems,
  templateClass,
  rolesOf,
  textStyleRolesOf,
  templateRolesOf,
  templateRoleCopies,
  valueCss,
} from './colors-model.js';
export {
  BUTTON_BLUR,
  CHROME_ROLES,
  colorCssBuilds,
  roleColorsStyle,
  roleColorsCss,
} from './colors-css.js';
export {
  contrastOf,
  blendOver,
  LINE_CONTRAST,
  contrastResults,
  contrastWarnings,
  usedRoleColors,
} from './contrast.js';
