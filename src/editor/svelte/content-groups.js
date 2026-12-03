/**
 * What the Pages area shows: the editable texts of the page in the preview (or of the
 * footer's widgets), grouped by widget (a page's sections hold widgets, src/render/layout/). Plain
 * functions over the store and the preview; ContentPanel.svelte renders the result.
 */
import { parse } from '../lib/pointer.js';
import { sourceIdOf, sourceIds } from '../../render/files.js';
import { pointer } from '../../render/helpers.js';
import { labelOf } from '../../render/schemas.js';
import { widgetType } from '../../widgets/index.js';
import { bindTypeOf } from '../../render/layout/bindings.js';
import { targetFile } from '../layout-sync.js';
import { itemName, schemaFor } from './source-items.js';
import { TEXT_TYPES } from '../../render/property-types.js';

/** site.json values edited in the Site settings: [key, label, field type]. */
export const SITE_SETTINGS = [
  ['name', 'Site name', 'text'],
  ['timezone', 'Time zone of the clock (e.g. Europe/Amsterdam)', 'text'],
  ['jobTitle', 'Job title (for search engines)', 'text'],
  ['country', 'Country code (for search engines, e.g. NL)', 'text'],
];

/** site.json search and share defaults (src/render/seo.js), Site settings > SEO. robots is a Select. */
export const SEO_SETTINGS = [
  ['title', 'Home page title (in full)', 'text'],
  ['titleTemplate', 'Title of other pages: {page} is the page, {site} the site name', 'text'],
  ['description', 'Description (pages without their own)', 'multiline'],
  ['ogImage', 'Share image (pages without their own)', 'image'],
  ['url', 'Site URL (canonical links, og:url, sitemap.xml)', 'text'],
];

/** Lists in content/en/sources/ (people, places, projects, ...). */
export const isSource = (file) => sourceIdOf(file) !== null;

/** Pointer parts into an item of a source file: ["items", "2", ...]. */
const isItemPtr = (file, parts) => isSource(file) && parts[0] === 'items' && /^\d+$/.test(parts[1]);

/**
 * Human label for a pointer, e.g. sources/people.json#/items/0/name -> "Noor Vermeer / Name": a
 * source item by its name and its property by the schema's label.
 */
export function labelFor(store, { file, ptr }) {
  const parts = parse(ptr);
  if (isItemPtr(file, parts)) {
    const schema = schemaFor(store, file);
    const item = store.current[file]?.items?.[parts[1]];
    const name = item ? itemName(item, schema) : `#${Number(parts[1]) + 1}`;
    const property = schema.properties.find((f) => f.key === parts[2]);
    return [name, property?.label ?? parts[2], ...parts.slice(3)].filter(Boolean).join(' / ');
  }
  return parts.map((p) => (/^\d+$/.test(p) ? `#${Number(p) + 1}` : p)).join(' / ');
}

/**
 * A field's label: its key made readable; an image in a list (".../images/1/src") is "Image 2",
 * a column's title "<Name> column title".
 */
function fieldLabel(f) {
  const parts = parse(f.ptr);
  if (f.type === 'image' && parts.at(-1) === 'src' && /^\d+$/.test(parts.at(-2)))
    return `Image ${Number(parts.at(-2)) + 1}`;
  if (f.type === 'image' && parts.at(-2) === 'images' && /^\d+$/.test(parts.at(-1)))
    return `Image ${Number(parts.at(-1)) + 1}`;
  if (parts.at(-3) === 'columns') return `${labelOf(parts.at(-2))} column title`;
  return labelOf(parts.at(-1));
}

/** A preview field as the panel shows it: with its label. */
const described = (f) => ({ ...f, label: fieldLabel(f) });

/** The sections of page file `file` (its "sections" list). */
function sectionsOf(store, file) {
  const list = store.current[file]?.sections;
  return Array.isArray(list) ? list : [];
}

/** A short name for widget b: its first text (label, title, eyebrow, caption), at most 40 characters. */
export function nameOf(s) {
  const text = [s?.label, s?.title, s?.eyebrow, s?.caption].find(
    (v) => typeof v === 'string' && v.trim(),
  );
  const line = String(text || '')
    .replace(/\s+/g, ' ')
    .trim();
  return line.length > 40 ? `${line.slice(0, 39)}…` : line;
}

/**
 * The fields of a widget from its type's registry entry: [{ edit, file, ptr, type, label }].
 * base: the widget's path in its file (['sections', 0, 'widgets', 1]).
 * A list field is one entry { list: true, edit, file, ptr, label, item, image, items }: items
 * holds each item's fields ([[field, ...], ...]), item a new item, image the subkey of a
 * image item ('' for a list of images, null for none) so Add can open the Media window.
 */
function registryFields(file, base, s, t) {
  // a list item's subkey type can be { type, label, options } (src/widgets/index.js).
  // bindType: what it can show of an item as a whole (src/render/layout/bindings.js; a list
  // item's text subkey binds as text, other list items can't, null); textual: a bound one
  // can have a format ("{value} images")
  const field = (path, type, label, whole = false, sub = false) => {
    const ptr = pointer([...base, ...path]);
    const def = type && typeof type === 'object' ? type : { type };
    return {
      edit: `${file}#${ptr}`,
      file,
      ptr,
      type: def.type || 'text',
      label: def.label || label,
      half: def.width === 'half',
      ...(def.options ? { options: def.options } : {}),
      ...(def.unset ? { unset: def.unset } : {}),
      bindType: whole
        ? bindTypeOf(def)
        : sub && TEXT_TYPES.includes(def.type || 'text')
          ? def.type || 'text'
          : null,
      textual: TEXT_TYPES.includes(def.type || 'text'),
    };
  };
  return (t.settings || []).map((f) => {
    if (!f.list) {
      const row = field([f.key], f, f.label, true);
      if (typeof f.errorHint === 'function') row.errorHint = f.errorHint;
      if (typeof f.debounce === 'number') row.debounce = f.debounce;
      return row;
    }
    const items = Array.isArray(s[f.key]) ? s[f.key] : [];
    const subs = typeof f.list === 'string' ? null : Object.entries(f.list);
    const ptr = pointer([...base, f.key]);
    return {
      list: true,
      edit: `${file}#${ptr}`,
      file,
      ptr,
      label: f.label,
      item: f.item ?? (subs ? Object.fromEntries(subs.map(([k]) => [k, ''])) : ''),
      image: subs
        ? (subs.find(([, type]) => (type?.type ?? type) === 'image')?.[0] ?? null)
        : f.list === 'image'
          ? ''
          : null,
      items: items.map((_, j) =>
        subs
          ? subs.map(([sub, type]) =>
              field([f.key, j, sub], type, sub === 'src' ? 'Image' : labelOf(sub), false, true),
            )
          : [field([f.key, j], f.list, `${f.label} ${j + 1}`)],
      ),
    };
  });
}

/**
 * A group's fields in panel order, the plain ones in runs (a run is laid out in rows) between
 * the lists: [{ list: field } | { fields: [field, ...] }].
 */
export function runsOf(fields) {
  const out = [];
  for (const f of fields) {
    if (f.list) out.push({ list: f });
    else if (out.at(-1)?.fields) out.at(-1).fields.push(f);
    else out.push({ fields: [f] });
  }
  return out;
}

/** Every field of a group, list items included. */
export const allFields = (g) => g.fields.flatMap((f) => (f.list ? f.items.flat() : [f]));

/**
 * Group for widget `j` of section `at` of page file `file`: id the widget's, titled by its
 * type, named by its text, with its on/off toggle, settings (config) and its type's fields.
 */
function widgetGroup(store, file, at, j) {
  const s = sectionsOf(store, file)[at].widgets[j];
  const t = widgetType(s?.type);
  const sources = sourceIds(store.current);
  const base = `/sections/${at}/widgets/${j}`;
  return {
    id: s.id,
    type: s?.type,
    widget: { at, j },
    file,
    icon: t?.icon || 'question',
    title: t?.label || `Unknown type "${s?.type}"`,
    name: nameOf(s) || (typeof s?.role === 'string' && s.role.trim()) || '',
    toggle: { file, ptr: `${base}/config/enabled` },
    config: (t?.config || []).map((c) => ({
      ...c,
      ptr: `${base}/config/${c.key}`,
      // a source list may be missing: it stays pickable, marked
      options:
        c.type === 'source'
          ? [
              ...(c.empty ? [['', c.empty]] : []),
              ...[...new Set([s.config?.[c.key], ...sources])]
                .filter(Boolean)
                .map((id) => [id, `${id}.json${sources.includes(id) ? '' : ' (missing)'}`]),
            ]
          : c.options,
    })),
    fields: t ? registryFields(file, ['sections', at, 'widgets', j], s, t) : [],
  };
}

/**
 * Which group a preview field belongs to: { id, title }; null for a widget's own fields (a
 * page or the footer is only sections of widgets: any other text of theirs has no group).
 * A source list item's text (a name in a list widget) is edited in the Sources modal:
 * "source:<id>", never a group of its own.
 */
export function groupFor(store, { file, ptr }) {
  return isItemPtr(file, parse(ptr))
    ? { id: `source:${sourceIdOf(file)}`, title: `${sourceIdOf(file)}.json` }
    : null;
}

/**
 * The preview's fields of `target`'s file (the page's or the footer's): { edit, file, ptr,
 * type }. The Header has none here (HeaderPart.svelte edits it).
 */
function fieldsOf(bridge, file) {
  if (!file) return [];
  return bridge
    .editFields()
    .map(({ edit, file, ptr, type }) => ({ edit, file, ptr, type }))
    .filter((f) => f.file === file && !f.ptr.endsWith('/enabled')); // on/off flags have their own toggle
}

/**
 * The Pages area's groups for `target`: the page's (or footer's) widgets, in section and
 * widget order (`widget`: { at, j }, where it is), each with its fields.
 * [{ id, title, name?, widget?, file?, icon?, toggle?, config?, fields: [{ edit, file, ptr, type, label }] }]
 */
export function contentGroups(store, bridge, target) {
  const file = targetFile(target, bridge.doc);
  const groups = new Map();
  const add = (group) => {
    if (!groups.has(group.id)) groups.set(group.id, { fields: [], ...group });
    return groups.get(group.id);
  };

  // Every widget, even the ones without text (they still have a toggle and settings).
  const at = {}; // widget group ids by their place ("0/1")
  sectionsOf(store, file).forEach((s, i) =>
    (Array.isArray(s?.widgets) ? s.widgets : []).forEach((widget, j) => {
      at[`${i}/${j}`] = add(widgetGroup(store, file, i, j));
    }),
  );

  // a widget's text its type doesn't list (e.g. an image credit): added to its group
  for (const f of fieldsOf(bridge, file)) {
    const [, i, , j] = parse(f.ptr);
    const g = at[`${i}/${j}`];
    if (g && !allFields(g).some((x) => x.edit === f.edit)) g.fields.push(described(f));
  }
  return [...groups.values()];
}
