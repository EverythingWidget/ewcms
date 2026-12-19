import { isObject } from '../is.js';
import { WIDGET_TYPES } from '../../widgets/index.js';
import { TEXT_STYLES } from './text-styles.js';
import googleFontsCatalog from './google-fonts-catalog.json' with { type: 'json' };

export { TEXT_STYLES };

export const TYPE_SCALE = {
  title: { min: 72, max: 250, line: 0.82 },
  heading: { min: 38, max: 104, line: 0.92 },
  subheading: { min: 22, max: 36, line: 1.15 },
  statement: { min: 30, max: 72, line: 1.06 },
  paragraph: { min: 16, max: 16, line: 1.75 },
  label: { min: 11, max: 11, line: 1.55 },
  small: { min: 12, max: 12, line: 1.5 },
};
export const TYPE_KEYS = [
  ['min', 'min', 'px'],
  ['max', 'max', 'px'],
  ['line', 'lh', ''],
];

const TYPE_RANGE = { min: [4, 500], max: [4, 500], line: [0.5, 4] };

export const TYPE_WEIGHTS = [300, 400, 500, 600, 700];
export const TYPE_CASES = ['none', 'uppercase', 'lowercase', 'capitalize'];
export const BODY_KEYS = [
  ['size', 'size', 'px'],
  ['line', 'lh', ''],
  ['weight', 'weight', ''],
  ['letterSpacing', 'letter-spacing', 'em'],
];

export const NAV_TEXT_KEYS = [
  ['size', 'size', 'px'],
  ['weight', 'weight', ''],
  ['letterSpacing', 'letter-spacing', 'em'],
  ['case', 'case', ''],
];

export const BUTTON_TEXT_KEYS = [
  ['size', 'size', 'px'],
  ['weight', 'weight', ''],
  ['letterSpacing', 'letter-spacing', 'em'],
  ['case', 'case', ''],
];

export const TYPE_RESERVED = {
  fonts: ['display', 'body', 'nav'],
};

export const TYPE_ROLE_FOLLOWS = { nav: 'label' };

export const TYPE_FONT_OF = {
  title: 'display',
  heading: 'display',
  subheading: 'display',
  statement: 'display',
  paragraph: 'body',
  label: 'body',
  small: 'body',
};

const quoteFamily = (name) => `'${name.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

export function fontsOf(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const item of list) {
    if (!isObject(item) || typeof item.family !== 'string') continue;
    const family = item.family
      .trim()
      .replace(/^(['"])(.*)\1$/, '$2')
      .trim();
    if (!family || seen.has(family)) continue;
    seen.add(family);
    const fallback =
      typeof item.fallback === 'string' && item.fallback.trim()
        ? item.fallback.trim()
        : 'sans-serif';
    out.push({ family, fallback, stack: `${quoteFamily(family)}, ${fallback}` });
  }
  return out;
}

export const knownFonts = (fonts, typography) =>
  fontsOf([
    ...(Array.isArray(fonts) ? fonts : []),
    ...(isObject(typography) && Array.isArray(typography.families) ? typography.families : []),
  ]);

export function typeFontWarnings(typography, fonts) {
  const names = knownFonts(fonts, typography).map((f) => f.family);
  const listed = names.join(', ') || 'none';
  const known = new Set(names);
  const typo = isObject(typography) ? typography : {};
  const out = [];
  const global = isObject(typo.fonts) ? typo.fonts : {};
  for (const role of TYPE_RESERVED.fonts) {
    const v = global[role];
    if (typeof v === 'string' && v.trim() && !known.has(v))
      out.push(`"typography.fonts.${role}" "${v}" is not a font this theme provides (${listed})`);
  }
  for (const k of [...Object.keys(TYPE_SCALE), 'buttons']) {
    const v = isObject(typo[k]) ? typo[k].font : undefined;
    if (typeof v === 'string' && v.trim() && !known.has(v))
      out.push(`"typography.${k}.font" "${v}" is not a font this theme provides (${listed})`);
  }
  return out;
}

export const hasFitWidth = (type) =>
  (typeof type === 'string' ? WIDGET_TYPES[type] : type)?.fitWidth === true;

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

const lookSet = (o, key) => {
  const v = o[key];
  if (key === 'weight') return TYPE_WEIGHTS.includes(v);
  if (key === 'case') return TYPE_CASES.includes(v);
  if (key === 'letterSpacing') return isNum(v);
  return isNum(v) && v > 0;
};

export function typeOf(theme) {
  const own = isObject(theme?.typography) ? theme.typography : {};
  const out = {};
  for (const k of Object.keys(TYPE_SCALE)) {
    const o = isObject(own[k]) ? own[k] : {};
    const set = Object.fromEntries(
      TYPE_KEYS.filter(([key]) => isNum(o[key]) && o[key] > 0).map(([key]) => [key, o[key]]),
    );
    if (Object.keys(set).length) out[k] = set;
  }
  return out;
}

const LOOK_VARS = [
  ['weight', 'weight', ''],
  ['letterSpacing', 'letter-spacing', 'em'],
  ['case', 'case', ''],
];

export function typeVarList(theme, fonts) {
  const out = [];
  for (const [k, s] of Object.entries(typeOf(theme)))
    for (const [key, suffix, unit] of TYPE_KEYS)
      if (s[key] !== undefined) out.push([`--type-${k}-${suffix}`, `${s[key]}${unit}`]);
  const known = new Map(knownFonts(fonts, theme?.typography).map((f) => [f.family, f.stack]));
  const typo = isObject(theme?.typography) ? theme.typography : {};
  const global = isObject(typo.fonts) ? typo.fonts : {};
  for (const role of TYPE_RESERVED.fonts) {
    const stack = known.get(typeof global[role] === 'string' ? global[role] : '');
    if (stack) out.push([`--f-${role}`, stack]);
  }
  for (const k of Object.keys(TYPE_SCALE)) {
    const name = isObject(typo[k]) ? typo[k].font : undefined;
    const stack = known.get(typeof name === 'string' ? name : '');
    if (stack) out.push([`--type-${k}-font`, stack]);
    const o = isObject(typo[k]) ? typo[k] : {};
    for (const [key, suffix, unit] of LOOK_VARS)
      if (lookSet(o, key)) out.push([`--type-${k}-${suffix}`, `${o[key]}${unit}`]);
  }
  const body = isObject(typo.body) ? typo.body : {};
  for (const [key, suffix, unit] of BODY_KEYS)
    if (lookSet(body, key)) out.push([`--body-${suffix}`, `${body[key]}${unit}`]);
  const nav = isObject(typo.nav) ? typo.nav : {};
  for (const [key, suffix, unit] of NAV_TEXT_KEYS)
    if (lookSet(nav, key)) out.push([`--nav-${suffix}`, `${nav[key]}${unit}`]);
  const buttons = isObject(typo.buttons) ? typo.buttons : {};
  const buttonFont = known.get(typeof buttons.font === 'string' ? buttons.font : '');
  if (buttonFont) out.push(['--btn-font', buttonFont]);
  for (const [key, suffix, unit] of BUTTON_TEXT_KEYS)
    if (lookSet(buttons, key)) out.push([`--btn-${suffix}`, `${buttons[key]}${unit}`]);
  return out;
}

export const TYPE_VARS = [
  ...TYPE_RESERVED.fonts.map((role) => `--f-${role}`),
  ...Object.keys(TYPE_SCALE).flatMap((k) => [
    ...TYPE_KEYS.map(([, suffix]) => `--type-${k}-${suffix}`),
    `--type-${k}-font`,
    ...LOOK_VARS.map(([, suffix]) => `--type-${k}-${suffix}`),
  ]),
  ...BODY_KEYS.map(([, suffix]) => `--body-${suffix}`),
  ...NAV_TEXT_KEYS.map(([, suffix]) => `--nav-${suffix}`),
  '--btn-font',
  ...BUTTON_TEXT_KEYS.map(([, suffix]) => `--btn-${suffix}`),
];

export const typeVars = (theme, fonts) =>
  typeVarList(theme, fonts)
    .map(([name, value]) => `${name}: ${value}`)
    .join('; ');

function checkLook(k, key, v) {
  if (key === 'weight')
    return TYPE_WEIGHTS.includes(v)
      ? []
      : [`typography.${k}.weight must be ${TYPE_WEIGHTS.join(', ')}`];
  if (key === 'case')
    return TYPE_CASES.includes(v)
      ? []
      : [`typography.${k}.case must be ${TYPE_CASES.join(', ')}`];
  if (key === 'letterSpacing')
    return isNum(v) ? [] : [`typography.${k}.letterSpacing must be a number (em)`];
  if (!isNum(v)) return [`typography.${k}.${key} must be a number`];
  if (v <= 0) return [`typography.${k}.${key} must be more than 0`];
  if (key === 'size' && (v < 4 || v > 500))
    return [`typography.${k}.size must be from 4 to 500 (px)`];
  if (key === 'line' && (v < 0.5 || v > 4)) return [`typography.body.line must be from 0.5 to 4`];
  return [];
}

export const FAMILY_NAME = /^[\w][\w .'-]*$/;

const GOOGLE_FONTS = new Map(googleFontsCatalog.map((family) => [family.toLowerCase(), family]));

export function normalizeGoogleFont(name) {
  return typeof name === 'string' ? GOOGLE_FONTS.get(name.trim().toLowerCase()) : undefined;
}

export function googleFontError(name) {
  const canonical = normalizeGoogleFont(name);
  if (!canonical)
    return `"${String(name).trim()}" is not a Google Fonts family (check the spelling on fonts.google.com)`;
  if (canonical !== name.trim()) return `"${name.trim()}" should be written "${canonical}"`;
  return '';
}

function checkFamilies(list) {
  if (!Array.isArray(list))
    return ['typography.families must be a list of { family, weights }'];
  const out = [];
  list.forEach((item, i) => {
    const at = `typography.families[${i}]`;
    if (!isObject(item)) {
      out.push(`${at} must be an object { family, weights }`);
      return;
    }
    for (const key of Object.keys(item))
      if (key !== 'family' && key !== 'weights') out.push(`${at}: unknown key "${key}"`);
    if (typeof item.family !== 'string' || !FAMILY_NAME.test(item.family.trim()))
      out.push(`${at}.family must be a Google Fonts family name`);
    else if (googleFontError(item.family)) out.push(`${at}.family: ${googleFontError(item.family)}`);
    if (
      !Array.isArray(item.weights) ||
      !item.weights.length ||
      !item.weights.every((w) => TYPE_WEIGHTS.includes(w))
    )
      out.push(`${at}.weights must be a list of ${TYPE_WEIGHTS.join(', ')}`);
  });
  return out;
}

export function checkType(t) {
  const out = [];
  if (t === undefined) return out;
  if (!isObject(t))
    return ['"typography" must be an object { fonts?, body?, nav?, buttons?, <style>: { min, max, line, font, weight, letterSpacing, case } }'];
  const keys = TYPE_KEYS.map(([key]) => key);
  for (const [k, s] of Object.entries(t)) {
    if (k === 'families') {
      out.push(...checkFamilies(s));
      continue;
    }
    const reserved = TYPE_RESERVED[k];
    if (reserved) {
      if (!isObject(s)) {
        out.push(`typography.${k} must be an object { ${reserved.join(', ')} }`);
        continue;
      }
      for (const [key, v] of Object.entries(s)) {
        if (!reserved.includes(key)) out.push(`typography.${k}: unknown key "${key}"`);
        else if (typeof v !== 'string' || !v.trim())
          out.push(`typography.${k}.${key} must be a string`);
      }
      continue;
    }
    if (k === 'nav') {
      if (!isObject(s)) {
        out.push('typography.nav must be an object { size, weight, letterSpacing, case }');
        continue;
      }
      for (const [key, v] of Object.entries(s)) {
        if (!NAV_TEXT_KEYS.some(([n]) => n === key))
          out.push(`typography.nav: unknown key "${key}"`);
        else out.push(...checkLook('nav', key, v));
      }
      continue;
    }
    if (k === 'buttons') {
      if (!isObject(s)) {
        out.push(
          'typography.buttons must be an object { font, size, weight, letterSpacing, case }',
        );
        continue;
      }
      for (const [key, v] of Object.entries(s)) {
        if (key === 'font') {
          if (typeof v !== 'string' || !v.trim())
            out.push('typography.buttons.font must be a string');
        } else if (!BUTTON_TEXT_KEYS.some(([b]) => b === key))
          out.push(`typography.buttons: unknown key "${key}"`);
        else out.push(...checkLook('buttons', key, v));
      }
      continue;
    }
    if (k === 'body') {
      if (!isObject(s)) {
        out.push('typography.body must be an object { size, line, weight, letterSpacing }');
        continue;
      }
      for (const [key, v] of Object.entries(s)) {
        if (!BODY_KEYS.some(([b]) => b === key))
          out.push(`typography.body: unknown key "${key}"`);
        else out.push(...checkLook('body', key, v));
      }
      continue;
    }
    if (!TYPE_SCALE[k]) {
      out.push(`typography: unknown style "${k}" (${Object.keys(TYPE_SCALE).join(', ')})`);
      continue;
    }
    if (!isObject(s)) {
      out.push(
        `typography.${k} must be an object { min, max, line, font, weight, letterSpacing, case }`,
      );
      continue;
    }
    for (const [key, v] of Object.entries(s)) {
      if (key === 'font') {
        if (typeof v !== 'string' || !v.trim()) out.push(`typography.${k}.font must be a string`);
        continue;
      }
      if (key === 'weight' || key === 'letterSpacing' || key === 'case') {
        out.push(...checkLook(k, key, v));
        continue;
      }
      if (!keys.includes(key)) out.push(`typography.${k}: unknown key "${key}"`);
      else if (!isNum(v)) out.push(`typography.${k}.${key} must be a number`);
      else if (v <= 0) out.push(`typography.${k}.${key} must be more than 0`);
      else if (v < TYPE_RANGE[key][0] || v > TYPE_RANGE[key][1])
        out.push(
          `typography.${k}.${key} must be from ${TYPE_RANGE[key][0]} to ${TYPE_RANGE[key][1]}${key === 'line' ? '' : ' (px)'}`,
        );
    }
    const min = isNum(s.min) ? s.min : TYPE_SCALE[k].min;
    const max = isNum(s.max) ? s.max : TYPE_SCALE[k].max;
    if (min > max) out.push(`typography.${k}: min (${min}px) is more than max (${max}px)`);
  }
  return out;
}

export function checkScale(widget) {
  const out = [];
  if (widget?.fit !== undefined)
    out.push('"fit" is a line\'s now (a line\'s "fit": true for Full-width line)');
  if (widget?.scale !== undefined)
    out.push('"scale" (Shrink to fit) was removed: delete "scale" from this widget');
  return out;
}
