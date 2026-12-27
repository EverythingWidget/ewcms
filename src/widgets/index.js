import text from './text/index.js';
import image from './image/index.js';
import map from './map/index.js';
import video from './video/index.js';
import embed from './embed/index.js';
import button from './button/index.js';
import form from './form/index.js';
import list from './list/index.js';
import divider from './divider/index.js';
import socialIcons from './social-icons/index.js';
import icon from './icon/index.js';
import table from './table/index.js';
import { details } from './list/details.js';
import { isSegments } from '../render/layout/segments.js';

export { flatWidgets, nestingProblems } from './list/nested.js';
export { detailsWarnings } from './list/details.js';
export { STYLE_KEYS } from './list/item-style.js';
export { templateOfPath, templatePreview } from './list/template-preview.js';
export { checkItemTemplate } from './list/template-check.js';

export const BUILTIN_WIDGETS = Object.freeze([
  text,
  image,
  map,
  video,
  embed,
  button,
  form,
  list,
  divider,
  socialIcons,
  icon,
  table,
]);

export const WIDGET_TYPES = {};

export const TEMPLATE_WIDGETS = Object.freeze([details]);
const TEMPLATE_TYPES = Object.fromEntries(TEMPLATE_WIDGETS.map((t) => [t.type, t]));

export const widgetType = (type) => WIDGET_TYPES[type] || TEMPLATE_TYPES[type];

const BUILTIN = new Set(BUILTIN_WIDGETS.map((t) => t.type));
const TYPE_NAME = /^[a-z][a-z0-9-]*$/;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

export function templateFields(def) {
  const rows = (list, at) =>
    (Array.isArray(list) ? list : [])
      .filter((e) => e?.inTemplate)
      .map((e) => ({
        key: `${at}${e.key}`,
        label: e.label,
        ...(isObj(e.inTemplate) ? e.inTemplate : {}),
      }));
  return [
    ...rows(def?.settings, ''),
    ...(def?.inTemplate?.fields || []),
    ...rows(def?.config, 'config/'),
  ];
}

export function widgetProblems(def) {
  if (!isObj(def)) return ['its default export must be a widget definition (an object)'];
  const out = [];
  if (typeof def.type !== 'string' || !TYPE_NAME.test(def.type))
    out.push('"type" must be a name in lowercase letters, digits and "-" ("quote", "price-list")');
  if (typeof def.label !== 'string' || !def.label) out.push('"label" must be a text');
  if (typeof def.render !== 'function') out.push('"render" must be a function (data, ctx, widget)');
  if (def.fields !== undefined)
    out.push('"fields" is "settings" now: write `settings: [{ key, label, type? }]`');
  if (def.settings !== undefined && !Array.isArray(def.settings))
    out.push('"settings" must be a list');
  if (
    def.renderOnChange !== undefined &&
    !(Array.isArray(def.renderOnChange) && def.renderOnChange.every((k) => typeof k === 'string'))
  )
    out.push('"renderOnChange" must be a list of keys ("src", "config.template")');
  if (def.config !== undefined && !Array.isArray(def.config)) out.push('"config" must be a list');
  if (def.defaults !== undefined && !isObj(def.defaults)) out.push('"defaults" must be an object');
  for (const k of ['icon', 'line', 'sketch'])
    if (def[k] !== undefined && typeof def[k] !== 'string') out.push(`"${k}" must be a text`);
  return out;
}

function registerType(def, from, { builtin = false } = {}) {
  const name = def?.type || '?';
  if (def?.renderOnChange === undefined) {
    console.warn(
      `${from}: widget "${name}" has no renderOnChange: it is not registered. Add renderOnChange: [] if nothing needs a re-render, or list the keys that do.`,
    );
    if (name !== '?' && !BUILTIN.has(name)) delete WIDGET_TYPES[name];
    const problems = widgetProblems(def);
    if (!problems.length) return;
    throw new Error(`${from}: widget "${name}": ${problems.join('; ')}`);
  }
  const problems = widgetProblems(def);
  if (problems.length) throw new Error(`${from}: widget "${name}": ${problems.join('; ')}`);
  if (!builtin && BUILTIN.has(def.type))
    throw new Error(`${from}: widget "${def.type}" is a built-in widget's type: use another`);
  WIDGET_TYPES[def.type] = def;
}

for (const def of BUILTIN_WIDGETS) registerType(def, 'built-in widgets', { builtin: true });

export function registerWidgets(defs, from = 'ewcms.config.mjs widgets') {
  for (const def of defs) registerType(def, from);
  return WIDGET_TYPES;
}

export const isCustomWidget = (type) => !!WIDGET_TYPES[type] && !BUILTIN.has(type);

export const ALWAYS_RENDER_ON_CHANGE = Object.freeze(['type', 'source', 'config.missing']);

const valueAt = (widget, key) =>
  key.startsWith('config.') ? widget?.config?.[key.slice(7)] : widget?.[key];

const renderKeysOf = (widget) => [
  ...ALWAYS_RENDER_ON_CHANGE,
  ...(widgetType(widget?.type)?.renderOnChange ?? []),
];

export function renderKeyOf(widget) {
  const listed = renderKeysOf(widget);
  const bound = [
    ...Object.entries(widget || {}),
    ...Object.entries(widget?.config || {}).map(([k, v]) => [`config.${k}`, v]),
  ]
    .filter(([k, v]) => !listed.includes(k) && isSegments(v))
    .sort(([a], [b]) => (a < b ? -1 : 1));
  const standIn = (widgetType(widget?.type)?.settings || [])
    .filter((f) => f.fallback)
    .map((f) => [f.key, widget?.[f.key] === undefined || widget?.[f.key] === null]);
  return JSON.stringify([listed.map((key) => valueAt(widget, key) ?? null), bound, standIn]);
}
