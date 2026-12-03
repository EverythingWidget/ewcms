/**
 * The widget registry: what a widget of each type shows and which settings the editor offers
 * for it. Every widget, built in or the site's own, is a widget module: a folder whose
 * index.js default-exports its definition (below), with an optional style.scss (its look,
 * bundled into the site's stylesheet) and client.js (its behaviour on the page: a default
 * export `(el) => cleanup?`, run for every one of its elements, .wgt--<type>). The built-ins
 * are the folders here, always on; a site adds its own in ewcms.config.mjs `widgets`
 * (src/cli/site-widgets.mjs loads them; the browser gets them from virtual:site-widgets). Widgets sit in the sections of a page (src/render/layout/index.js places them):
 *
 *   { "id": "wdg-k3x9", "type": "list", "label": "People", "heading": "Models",
 *     "source": { "mode": "all", "from": "people" }, "config": { "template": "preset:card" },
 *     "layout": { "base": { "col": 1, "span": 120, "row": 1 } } }
 *
 * The widget's own content (texts, images) sits next to its type, the items it shows under
 * "source" (../layout/source.js); how it works (its look, on/off) is under "config"; where it sits is the layout's (id, layout, layer,
 * size: layout keys, never a setting's key). A type:
 *
 *   type      its name in the content
 *   label     its name in the editor; icon: a Font Awesome icon name (no "fa-")
 *   line      one line on what it is, under its name in the editor's Add widget modal
 *   sketch    the modal's drawing of it: a type's name, or another type's (its drawing)
 *   drawing   the drawing itself (WidgetsModal.svelte): its shapes, each a string of the modal's
 *             shape classes (w40..w90 width, h4..h16 height, img, box, pill, sc s1..s3, mid) or
 *             { grid: n }, a row of n tiles; none: two plain lines
 *   placement optional { axes, box, fill, place, media }: its content box's Fit / Fill and
 *             place in the widget (../layout/place.js)
 *   fitWidth  optional true: its text lines can each fill its width (a line's "fit", the
 *             toolbar's Full-width line; ../text.js)
 *   scaleToFit  optional true: its whole text can scale down to fit it (the widget's "scale",
 *             Shrink to fit; ../layout/type.js)
 *   size      optional false: no Size (Auto / Rows / Aspect); every built-in has it
 *   settings  its content settings for the editor (each one field there; an item's properties
 *             can fill them, ../layout/bindings.js): [{ key, label, type?, width?, list?, item?, blank?, inPlace? }]
 *               type: 'text' (default) | 'multiline' (multi-line) | 'words' | 'number' | 'image'
 *                     (the types: ../property-types.js)
 *               width: 'half' shares a row with a half setting next to it (short texts)
 *               list: the setting is a list: a type for a list of values ('multiline'), or
 *                     { subkey: type } for a list of objects ({ title: 'text' }; a subkey
 *                     can also be 'source', a content/en/sources file, 'boolean' (a switch), or
 *                     { type, label, width?, options? }: a type with its label, 'select' with options
 *                     [[value, label]])
 *               item: a new item of the list (default: '' or the subkeys empty)
 *               check(value): optional, problems with the setting's value beyond its type
 *                     ('"images.0.phone" must be …', src/render/validate.js; the Hero's
 *                     images: each one's phone place)
 *               itemDefaults: { name, values }: an item's values never stored (each left out
 *                     when it equals its default, src/render/defaults.js; e.g. the Hero's
 *                     images: { name: 'image', values: { layer: 'back' } }); name: an item
 *                     in its messages ("section 1, widget 2 image 3")
 *               fallback: 'site.name': what the render shows while the setting is left out (the
 *                     Hero's name); the editor writes the site's name into its element
 *                     as that is typed (src/editor/shell-sync.js)
 *               blank: 'keep': emptied, its element stays (render shows '' in it), so the
 *                     editor writes an emptied value in place too; without it an emptied
 *                     text renders the widget again (it may leave the element out or show a
 *                     default instead)
 *               inPlace: { after(el, value) }: run in the editor's preview after it wrote a typed
 *                     value into the setting's element el (data-edit), for what the render
 *                     writes beside it (the Hero's name: --hero-word on its title)
 *             A text, multi-line, words or number setting typed is written into its elements
 *             in place (src/editor/layout-sync.js patchTexts); anything else renders the
 *             widget again.
 *   renderOnChange  required [key]: the keys whose change needs the server to render the widget
 *             again (its HTML changes in a way the editor can't write into the preview): a
 *             setting's key ("src", "fields") or a config entry's ("config.template"). An empty
 *             list is valid: nothing re-renders on a change (a text the editor writes in place,
 *             a setting with blank: 'keep', a config value with `inPlace` and a link
 *             (`inPlace.href`) update the preview themselves). Left out, the type is not
 *             registered (not in Add widget; the console warns with its name so the developer
 *             can add the list; an instance already on a page is skipped like an unknown type).
 *             A change to a listed key whose value the editor can't write in place
 *             (src/editor/layout-sync.js) renders the widget's section again
 *             (POST /__editor/render); the type, source and config.missing always do
 *             (ALWAYS_RENDER_ON_CHANGE). A site's own widget lists its keys the same way.
 *   config    how it works (its look, on/off): [{ key, label, type, options?, empty?, inPlace?, default?, writeConfig? }]
 *               type: 'source' (a content/en/sources file) | 'select' (options [[value, label]])
 *                     | 'text' | 'boolean'; every widget also has config.enabled (on/off; off: left out of the public page)
 *               inPlace: how the editor's preview shows a changed value in place, as render()
 *                     writes it, instead of rendering the widget again (src/editor/
 *                     widget-fields.js configStep): { on, var } sets the CSS variable var on
 *                     the widget's own element matching the selector on, or { on, class, when }
 *                     toggles class on it (on when the value is when); value(config) optional:
 *                     the value from the widget's config (default: config[key]; '', null or
 *                     undefined removes the variable). E.g. a List's gap:
 *                     { on: '.list__items--grid', var: '--list-gap', value: (c) => gapOf(c) || null }
 *               default: the value when the widget leaves the key out (the Layout tab shows it)
 *               writeConfig(config, value): optional, changing the setting writes the whole
 *                     config (a List's arrangement: Grid drops the carousel settings)
 *   inTemplate  optional { missing?, join?, fields? }: what the Template editor offers for it in a List's
 *             item template (TemplateWidgetFields.svelte): missing, When a value is missing
 *             (config.missing, ../layout/missing.js); join, Between facts (its join);
 *             fields, its template-only Content rows (a Button's Opens the item's page, an
 *             inner List's Items from, Summary and details' rows). A row that is also a page
 *             setting or config entry is declared there, once, with `inTemplate` (a Image's
 *             image, a Button's label and link, a List's Template; templateFields() lists
 *             them all, in order). A row: [{ key, label, type?,
 *             binds?, options?, help?, disabled?, value?, write?, structure?, replace?, empty?,
 *             editTemplate? }]
 *               key: the path under the widget ('src', 'config/link', 'source/mode')
 *               type: 'text' (default) | 'boolean' | 'select' | 'match' (an inner List's two
 *                     Match fields; theirs, ours, between: the two labels and the text between)
 *               binds: true: a parts field (the sample's properties, {number}, {back}, parent:
 *                     keys)
 *               options: a list [[value, label]], or a name of a set the Template editor
 *                     provides ('itemsFrom', 'listProps', 'sources', 'innerTemplates',
 *                     'detailsTemplates', 'bindsOrSummary')
 *               help: a string, or a function of the widget
 *               disabled: a function of the widget
 *               value(widget): the field's value (default: the key's)
 *               write(value): what to store (default: the value)
 *               structure: true: a structural change (the preview renders again)
 *               replace: 'source': changing it replaces the widget's source (an inner List's
 *                     Items from)
 *               empty: a first option ['', empty] for a select (a Details template: 'Pick a
 *                     template')
 *               editTemplate: true: Duplicate template / Edit template under the picker, as
 *                     a page List has (an inner List's Template, Summary and details' Details
 *                     template). Edit template's Back returns to this template.
 *             More in inTemplate, for `ewcms check` on an item template (src/render/validate.js
 *             checkTemplateWidget; nothing there names a type):
 *               check(widget, at, { gone }): its problems there beyond the grid's (an inner
 *                     List's source and settings, a Text's one line); gone(message) warns
 *               source: true: it can have a "source" there (an inner List); others can't
 *               keys: a templateOnly type's only keys (Summary and details)
 *               join: true also lets it store "join"; a fields row with key 'itemLink' lets
 *                     it store "itemLink" (a Button's)
 *   templateOnly  optional true: only on an item template (TEMPLATE_WIDGETS); its check(widget,
 *             at) and inTemplate.keys are all validate.js checks there
 *   ownItems(widget)  optional: true when it shows its own items, not a source's (a Custom
 *             List): a source left on it is unused, never a problem (../layout/bindings.js)
 *   checkBindings(content, widget, problem, deep)  optional: its problems that need the whole
 *             content (a List's carousel against its template), on a page and in a template;
 *             problem(level, message), deep: the page's count of deep-linked carousels
 *   goneIfEmpty  optional: its values ('label', 'config.link') any one of which, bound and
 *             coming out empty, leaves it out (a Button: ../layout/missing.js)
 *   templateOf(widget)  optional: the item template it shows its items with (a List's
 *             config.template; the editor's template uses, src/editor/lib/template-origin.js)
 *   hint      optional: a line the editor shows first in its Content tab (a Text: where its
 *             words are typed)
 *   defaults  a new widget of this type (Add widget)
 *   check(widget)  optional: more problems than its settings' types (src/render/validate.js)
 *   pageTitle(widget)  optional: the page's title from this widget, { title } (title undefined:
 *             none), or null to ask the next widget: its page's first one that gives one names it
 *             (src/render/routes.js pageTitle; a Text: its first title line)
 *   warn(widget)   optional: things to tell, not problems (ewcms check shows them, e.g. a
 *             List's leftover config.properties; src/render/validate.js)
 *   list      a list widget: it shows all its source's items (its source: All / From URL /
 *             None), not one (Item / From URL / None): ../layout/source.js
 *   noNesting  optional true: not offered in an item template that already sits inside another
 *             List (the Template editor's Add widget; a List, Summary and details)
 *   onePerTemplate  optional true: only one of this type in an item template (Summary and details)
 *   clearsClickable  optional true: adding it turns off Whole item clickable (the item is its
 *             summary, not a link)
 *   item      it needs an item (its source's first): without one it is skipped
 *   render(data, ctx, widget)  its HTML, one root element. data: the widget's values (bound
 *             settings filled in with the item's properties); widget: { id, file, ed, source,
 *             items, item, index, indexOf }: the widget's id, the page file, ed(key or path, type, { inline }), the editor marker of one
 *             of its settings, and what its source shows (widgetItems, ../layout/source.js)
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
 * Widget types that are gone, each with what to write instead: content that still has one is
 * rejected (src/render/validate.js); nothing converts it.
 */
export const RETIRED_WIDGETS = Object.freeze({
  photo: 'Photo ("photo") is gone: it is the image widget ("image") now. Rename "type" to "image".',
  panels:
    'Image panels ("panels") is gone: use a List ("list") with "config": { "custom": true, "template": "preset:panel", "columns": "2", "items": [{ "title", "source", "unit" }] }',
  grid: 'Image grid ("grid") is gone: use a List ("list") with a template (Album card: "tpl-acrp" / "tpl-acrl", or a preset)',
  projects:
    'Project list ("projects") is gone: use a List ("list") with "config": { "template": "tpl-prow", "columns": "1" } (or a row preset)',
  albums:
    'Album cards ("albums") is gone: use a List ("list") with a Card template ("preset:card", or "tpl-acrp" / "tpl-acrl")',
  album:
    'Album (the item) ("album") is gone: use a List ("list") with a From URL source and a template ("preset:plain", or a site template such as "tpl-albp" / "tpl-albl")',
});

/**
 * Template-only widget types that are gone (an item template's), each with what to do instead:
 * a template that still has one is rejected (src/render/validate.js).
 */
export const RETIRED_TEMPLATE_WIDGETS = Object.freeze({
  sideBySide:
    'Side by side is gone: place its widgets next to each other on the template\'s grid (each its own "layout")',
  toggle:
    'the toggle is gone: a "details" widget (Summary and details) shows the +/× where it sits',
});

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
 * or the row's own keys: binds, type, value, write …) give the row, their key and label kept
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
