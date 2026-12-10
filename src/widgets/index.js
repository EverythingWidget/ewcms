/**
 * The widget registry: the built-in types and a site's own (ewcms.config.mjs `widgets`), each a
 * module whose index.js default-exports its definition. A definition says what the widget shows
 * (`render(data, ctx, widget)`) and which settings, config and template rows the editor offers
 * for it (`settings`, `config`, `inTemplate`), which changes need a new render (`renderOnChange`,
 * required) and its checks. Every key of a definition, with its meaning: docs/widgets.md.
 */
import text from './text/index.js';
import image from './image/index.js';
import map from './map/index.js';
import video from './video/index.js';
import embed from './embed/index.js';
import button from './button/index.js';
import form from './form/index.js';
import hero from './hero/index.js';
import list from './list/index.js';
import { details } from './list/details.js';
import { isElements } from '../render/layout/elements.js';

/** The built-in widgets, always on, in the order the editor offers them. */
export const BUILTIN_WIDGETS = Object.freeze([
  text,
  image,
  map,
  video,
  embed,
  button,
  form,
  hero,
  list,
]);

/**
 * Every widget type: the built-ins, then the site's own (registerWidgets, from ewcms.config.mjs
 * `widgets`), by type. One object for the whole app: registering adds to it. Built-ins are
 * put in below, through the same registerType as a site's own (a type with no renderOnChange
 * is left out).
 */
export const WIDGET_TYPES = {};

/**
 * Template-only widget types: they sit on an item template, never on a page (the List
 * renders them). Not in WIDGET_TYPES, so a page's Add widget does not offer them.
 */
export const TEMPLATE_WIDGETS = Object.freeze([details]);
const TEMPLATE_TYPES = Object.fromEntries(TEMPLATE_WIDGETS.map((t) => [t.type, t]));

/** A type's definition: a page widget, or a template-only one (Summary and details). */
export const widgetType = (type) => WIDGET_TYPES[type] || TEMPLATE_TYPES[type];

const BUILTIN = new Set(BUILTIN_WIDGETS.map((t) => t.type));
const TYPE_NAME = /^[a-z][a-z0-9-]*$/;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/**
 * A type's Content rows in an item template (TemplateWidgetFields.svelte), each field declared
 * once for pages and templates: its settings and config entries that carry `inTemplate` (true,
 * or the row's own keys: properties, type, value, write …) give the row, their key and label kept
 * (a config entry's key under config/: 'config/link'); the type's template-only rows
 * (inTemplate.fields: a Button's Opens the item's page, an inner List's Items from) sit between
 * them: settings, template-only, config. A row's type is its own ('text' unless it says): a
 * Image's image is a parts field in a template, an image card on a page.
 */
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

/** What is wrong with a widget definition (a widget module's default export): messages. */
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

/**
 * Put a widget type in the registry. The one place a type is accepted: a definition with no
 * `renderOnChange` is left out and the console warns, so the developer can add the list (an
 * empty list is valid: nothing re-renders). Other problems still throw. A reload of a site
 * widget that dropped the list takes it out of the registry.
 */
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

/**
 * Add a site's own widgets (definitions) to WIDGET_TYPES, after the built-ins. A bad
 * definition or a built-in's type throws; the same type again replaces it (a reload).
 * `from`: where they come from, for the messages.
 */
export function registerWidgets(defs, from = 'ewcms.config.mjs widgets') {
  for (const def of defs) registerType(def, from);
  return WIDGET_TYPES;
}

/** Whether a type is one of the site's own (not built in). */
export const isCustomWidget = (type) => !!WIDGET_TYPES[type] && !BUILTIN.has(type);

/**
 * The keys every widget type needs a render for when they change, besides its own
 * `renderOnChange`: its type, the source it shows items from, and what to do with a missing
 * value (config.missing).
 */
export const ALWAYS_RENDER_ON_CHANGE = Object.freeze(['type', 'source', 'config.missing']);

/** A widget's value at a renderOnChange key: "title", or "config.template" (its config's). */
const valueAt = (widget, key) =>
  key.startsWith('config.') ? widget?.config?.[key.slice(7)] : widget?.[key];

/**
 * The keys of a widget whose change needs the server to render it again: the ones every
 * widget has (ALWAYS_RENDER_ON_CHANGE) and its type's `renderOnChange`.
 */
export const renderKeysOf = (widget) => [
  ...ALWAYS_RENDER_ON_CHANGE,
  ...(widgetType(widget?.type)?.renderOnChange ?? []),
];

/**
 * What the preview can't show without rendering the widget again: the values at its renderOnChange
 * keys (its type's list), and any value bound to an item's property ([{ property }]: the render
 * fills it from the item, the editor can't), and whether a setting with a `fallback` is left out
 * (the site's name stands in). Nothing else: a text, link or CSS value the editor
 * puts into the preview itself, on/off, where it sits, its size, text scale or motion never
 * render. Equal before and after an edit: no render. The one place that decides it.
 */
export function renderKeyOf(widget) {
  const listed = renderKeysOf(widget);
  const bound = [
    ...Object.entries(widget || {}),
    ...Object.entries(widget?.config || {}).map(([k, v]) => [`config.${k}`, v]),
  ]
    .filter(([k, v]) => !listed.includes(k) && isElements(v))
    .sort(([a], [b]) => (a < b ? -1 : 1));
  // a setting that shows the site's name while left out: taken out or put back renders
  const standIn = (widgetType(widget?.type)?.settings || [])
    .filter((f) => f.fallback)
    .map((f) => [f.key, widget?.[f.key] === undefined || widget?.[f.key] === null]);
  return JSON.stringify([listed.map((key) => valueAt(widget, key) ?? null), bound, standIn]);
}
