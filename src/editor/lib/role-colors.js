import {
  ROLE_COLORS_DEFAULTS,
  DEFAULT_ROLE_COLORS,
  OPACITY_ROLES,
  PALETTE_SIZE,
  ROLES,
  TEMPLATE_OPACITY_ROLES,
  TEMPLATE_ROLES,
  TEXT_STYLE_NAMES,
  TEXT_STYLE_PARENT,
  ROLE_COLORS,
  ROLE_COLORS_NAMES,
  buttonModeOf,
  contrastResults,
  isOpacity,
  isRoleValue,
  opacityOf,
  ownPaletteOf,
  pagePaletteOf,
  paletteOf,
  rolesOf,
  siteRoleColorsOf,
  templateRolesOf,
  textStyleRolesOf,
} from '../../render/theme/colors.js';
import { TEXT_STYLES } from '../../render/layout/text-styles.js';
import { LINE_STYLES } from '../../render/text.js';
import { isObject } from '../../render/is.js';

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
export const isHexColor = (v) => typeof v === 'string' && HEX.test(v.trim());
export const longHex = (v) => {
  const s = String(v).trim().toLowerCase();
  return s.length === 4 ? `#${[...s.slice(1)].map((c) => c + c).join('')}` : s;
};

const label = (name) => ROLE_COLORS.find(([n]) => n === name)?.[1] || name;
export const roleColorsLabel = label;
const roleOf = (key) => ROLES.find((r) => r.key === key);
export const textStyleLabel = (textStyle) => TEXT_STYLES[textStyle]?.label || textStyle;

export const defaultPaletteOf = (theme) => paletteOf({ ...(theme || {}), palette: undefined });

export const paletteShown = (theme) => paletteOf(theme);

export const isCustomSlot = (theme, i) => paletteOf(theme)[i] !== defaultPaletteOf(theme)[i];

export function paletteEdit(theme, i, hex) {
  if (!(i >= 0 && i < PALETTE_SIZE)) return null;
  if (hex !== undefined && !isHexColor(hex)) return null;
  const def = defaultPaletteOf(theme);
  const next = [...(ownPaletteOf(theme) || def)];
  next[i] = hex === undefined ? def[i] : longHex(hex);
  return next.every((c, j) => c === def[j]) ? undefined : next;
}

export function pagePaletteShown(theme, page) {
  const own = pagePaletteOf(page);
  return paletteOf(theme).map((site, i) => ({ hex: own?.[i] || site, own: !!own?.[i] }));
}

export function pagePaletteEdit(page, i, hex) {
  if (!(i >= 0 && i < PALETTE_SIZE)) return null;
  if (hex !== undefined && !isHexColor(hex)) return null;
  const next = [...(pagePaletteOf(page) || Array(PALETTE_SIZE).fill(null))];
  next[i] = hex === undefined ? null : longHex(hex);
  return next.some(Boolean) ? next : undefined;
}

const own = (theme, name) => {
  const t = isObject(theme?.roleColors) ? theme.roleColors[name] : undefined;
  return isObject(t) ? t : {};
};
const norm = (v) => (typeof v === 'string' ? (isHexColor(v) ? longHex(v) : v.toLowerCase()) : v);

export function rolePointer({ roleColors: name, key, textStyle, template }) {
  const at = `/roleColors/${name}${template ? `/templates/${template}` : ''}`;
  return textStyle ? `${at}/textStyles/${textStyle}` : `${at}/${key}`;
}

export function followsOf({ key, textStyle, template }) {
  if (textStyle) {
    const parent = roleOf(TEXT_STYLE_PARENT[textStyle]).label;
    return template ? `the template’s ${parent}` : parent;
  }
  if (template) return `the section’s ${roleOf(key).label}`;
  return '';
}

export function roleRow(theme, spec) {
  const { roleColors: name, key, textStyle, template } = spec;
  const roles = rolesOf(theme, name);
  let ownValue;
  let shown;
  let r;
  let follows = followsOf(spec);
  if (textStyle) {
    r = { label: textStyleLabel(textStyle), transparent: false, glass: false };
    const parentKey = TEXT_STYLE_PARENT[textStyle];
    if (template) {
      const t = templateRolesOf(theme, name, template);
      const section = textStyleRolesOf(own(theme, name))[textStyle];
      ownValue = t.textStyles[textStyle];
      shown = ownValue ?? t.roles[parentKey] ?? section ?? roles[parentKey];
      if (t.roles[parentKey] === undefined)
        follows = `the section’s ${section !== undefined ? textStyleLabel(textStyle) : roleOf(parentKey).label}`;
    } else {
      ownValue = textStyleRolesOf(own(theme, name))[textStyle];
      shown = ownValue ?? roles[parentKey];
    }
  } else {
    r = roleOf(key);
    if (template) {
      ownValue = templateRolesOf(theme, name, template).roles[key];
      shown = ownValue ?? roles[key];
    } else {
      const v = own(theme, name)[key];
      ownValue = isRoleValue(v, r.transparent, r.glass) ? norm(v) : undefined;
      shown = roles[key];
    }
  }
  const sub = !!(textStyle || template);
  const custom = sub
    ? ownValue !== undefined
    : ownValue !== undefined && ownValue !== ROLE_COLORS_DEFAULTS[name][key];
  return {
    label: r.label,
    own: ownValue,
    shown,
    custom,
    follows,
    transparent: !!r.transparent,
    glass: !!r.glass,
    mode: r.glass ? buttonModeOf(shown) : '',
  };
}

export function roleEdit(theme, spec, value) {
  const { roleColors: name, key, textStyle, template } = spec;
  if (!ROLE_COLORS_NAMES.includes(name)) return null;
  const r = textStyle ? { transparent: false, glass: false } : roleOf(key);
  if (!r || (template && !textStyle && !TEMPLATE_ROLES.includes(key))) return null;
  const ptr = rolePointer(spec);
  if (value === undefined) return { ptr, value: undefined };
  const v = norm(value);
  if (!isRoleValue(v, r.transparent, r.glass)) return null;
  if (!textStyle && !template && v === ROLE_COLORS_DEFAULTS[name][key]) return { ptr, value: undefined };
  return { ptr, value: v };
}

export function buttonModeValue(theme, spec, mode) {
  if (mode === 'glass' || mode === 'transparent') return mode;
  const now = roleRow(theme, spec).shown;
  if (buttonModeOf(now) === 'color') return now;
  return rolesOf(theme, spec.roleColors).accent;
}

export function swatchOf(theme, v) {
  if (Number.isInteger(v)) return paletteOf(theme)[v - 1] || '';
  return isHexColor(v) ? longHex(v) : '';
}

export function roleSwatch(theme, name, key, page = null) {
  if (key === 'muted') {
    const text = roleSwatch(theme, name, 'text', page);
    const bg = roleSwatch(theme, name, 'background', page);
    if (!text) return '';
    return bg && bg !== 'transparent'
      ? `color-mix(in oklab, ${text} 60%, ${bg})`
      : `color-mix(in srgb, ${text} 60%, transparent)`;
  }
  const v = rolesOf(theme, name)[key];
  if (v === undefined) return '';
  if (v === 'transparent' || v === 'glass') return 'transparent';
  const hex = Number.isInteger(v)
    ? pagePaletteOf(page)?.[v - 1] || paletteOf(theme)[v - 1] || ''
    : isHexColor(v)
      ? longHex(v)
      : '';
  if (!hex) return '';
  const pct = opacityOf(own(theme, name))[key];
  return pct !== undefined && pct < 100 ? `color-mix(in srgb, ${hex} ${pct}%, transparent)` : hex;
}

export function previewOf(theme, name) {
  const r = rolesOf(theme, name);
  return {
    background: swatchOf(theme, r.background),
    text: swatchOf(theme, r.text),
    title: swatchOf(theme, roleRow(theme, { roleColors: name, textStyle: 'title' }).shown),
    accent: swatchOf(theme, r.accent),
  };
}

export function customCount(theme, name) {
  const set = own(theme, name);
  let n = ROLES.filter((r) => roleRow(theme, { roleColors: name, key: r.key }).custom).length;
  n += Object.keys(textStyleRolesOf(set)).length + Object.keys(opacityOf(set)).length;
  for (const t of Object.values(isObject(set.templates) ? set.templates : {}))
    if (isObject(t))
      n +=
        Object.keys(t).filter((k) => k !== 'textStyles' && k !== 'opacity').length +
        Object.keys(textStyleRolesOf(t)).length +
        Object.keys(isObject(t.opacity) ? t.opacity : {}).filter((k) => isOpacity(t.opacity[k])).length;
  return n;
}

export const roleColorsEdit = (name, fallback) =>
  ROLE_COLORS_NAMES.includes(name) && name !== fallback ? name : undefined;

export const roleColorsShown = (value, fallback) => (ROLE_COLORS_NAMES.includes(value) ? value : fallback);

export const FOLLOW = 'follow';

export const followEdit = (picked) => (ROLE_COLORS_NAMES.includes(picked) ? picked : undefined);

export const followShown = (stored, fallback) =>
  ROLE_COLORS_NAMES.includes(stored)
    ? { value: stored, own: true, inherited: fallback }
    : { value: '', own: false, inherited: fallback };

export const siteRoleColorsEdit = (name) => roleColorsEdit(name, DEFAULT_ROLE_COLORS);
export { siteRoleColorsOf };

export const TEXT_STYLE_ROWS = Object.freeze(
  LINE_STYLES.map(([textStyle]) => textStyle).filter((textStyle) => TEXT_STYLE_NAMES.includes(textStyle)),
);

export const opacityPointer = ({ roleColors: name, key, template }) =>
  `/roleColors/${name}${template ? `/templates/${template}` : ''}/opacity/${key}`;

export const hasOpacity = ({ key, textStyle, template }) =>
  !textStyle && (template ? TEMPLATE_OPACITY_ROLES : OPACITY_ROLES).includes(key);

export function opacityRow(theme, spec) {
  if (!hasOpacity(spec)) return null;
  const { roleColors: name, key, template } = spec;
  const section = opacityOf(own(theme, name))[key];
  let ownValue;
  let inherited = 100;
  if (template) {
    const all = own(theme, name).templates;
    const set = isObject(all) && isObject(all[template]) ? all[template] : {};
    const v = isObject(set.opacity) ? set.opacity[key] : undefined;
    ownValue = isOpacity(v) ? v : undefined;
    inherited = section ?? 100;
  } else ownValue = section;
  const shown = roleRow(theme, spec).shown;
  return {
    own: ownValue,
    inherited,
    shown: ownValue ?? inherited,
    off: shown === 'transparent' || shown === 'glass',
  };
}

export function opacityEdit(theme, spec, pct) {
  if (!ROLE_COLORS_NAMES.includes(spec.roleColors) || !hasOpacity(spec)) return null;
  const ptr = opacityPointer(spec);
  if (pct === undefined) return { ptr, value: undefined };
  if (!isOpacity(pct)) return null;
  return { ptr, value: !spec.template && pct === 100 ? undefined : pct };
}

export function roleResetEdit(theme, spec) {
  const { roleColors: name, key, template } = spec;
  const ptr = `/roleColors/${name}${template ? `/templates/${template}` : ''}`;
  const base = own(theme, name);
  const cur = template ? (isObject(base.templates) ? base.templates[template] : undefined) : base;
  const next = isObject(cur) ? structuredClone(cur) : {};
  delete next[key];
  if (isObject(next.opacity)) {
    delete next.opacity[key];
    if (!Object.keys(next.opacity).length) delete next.opacity;
  }
  return { ptr, value: Object.keys(next).length ? next : undefined };
}

export function contrastRow(theme, spec) {
  if (spec.textStyle) return null;
  return contrastIndex(theme, spec.roleColors, spec.template).get(spec.key) || null;
}

export function contrastIndex(theme, name, template = null) {
  const all = contrastResults(theme, name, { template: template || null });
  return new Map(all.filter((c) => !c.textStyle).map((c) => [c.key, c]));
}

export function contrastText(c) {
  if (!c) return null;
  const on = roleOf(c.on).label;
  const blended = c.seeThrough ? ' (blended)' : '';
  if (c.ratio === null)
    return {
      ratio: '',
      verdict: 'Not checked',
      need: c.key === 'line' && !c.fg ? 'no line' : "what’s behind the page isn’t known",
    };
  const ratio = `${(Math.floor(c.ratio * 10) / 10).toFixed(1)}:1`;
  if (c.hint) return { ratio, verdict: '', need: `on ${on}${blended} · a hint: 3:1 shows well` };
  return { ratio, verdict: c.pass ? 'Pass' : 'Fail', need: `${c.min}:1 on ${on}${blended}` };
}
