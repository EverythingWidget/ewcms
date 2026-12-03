/**
 * Plain helpers for source items (Sources, SourcesModal.svelte, and the Content
 * tab): the source's schema (src/render/schemas.js), an item's name and list line, its
 * properties as the editor's fields, a new item, the slug format.
 */
import { pointer } from '../../render/helpers.js';
import { itemsOf, schemaFile, sourceIdOf } from '../../render/files.js';
import { itemTitle, newItemOf, schemaOf } from '../../render/schemas.js';
import { controlOf } from '../../render/property-types.js';
import { asLink } from '../../render/hrefs.js';

/** A link property as a short text: its address, a page or an item by its id. */
export const linkText = (v) => {
  const l = asLink(v);
  return l?.href ?? l?.page ?? l?.item?.id ?? '';
};

/** The schema of a source file ("sources/people.json") in the store: its schema file, else inferred. */
export function schemaFor(store, file) {
  const id = sourceIdOf(file);
  const data = (f) => store.current[f];
  return schemaOf(
    { sources: { [id]: itemsOf(data(file)) }, schemas: { [id]: data(schemaFile(id)) } },
    id,
  );
}

export const itemName = (item, schema) => itemTitle(item, schema) || 'Untitled';

/** The line under an item's name in lists: its "list" properties, else its slug. */
export const itemMeta = (item, schema) =>
  (schema.properties || [])
    .filter((f) => f.list && item?.[f.key] !== undefined && item[f.key] !== '')
    .map((f) => (f.type === 'link' ? linkText(item[f.key]) : item[f.key]))
    .filter((v) => v !== '')
    .join(' · ') ||
  (schema.slug ? item?.[schema.slug] : '') ||
  '';

export const pad = (i) => String(i + 1).padStart(2, '0');

export { slugify } from '../../render/helpers.js';

/**
 * What the editor shows for schema property `f` (a value at `path` in item i of `file`):
 * { key, label, path, edit, ptr, type (a widget: 'link' is LinkField), half, help, options ([[value, label]]) }.
 */
function fieldOf(file, i, path, f, label = f.label) {
  const ptr = pointer(['items', i, ...path]);
  return {
    key: path.join('.'),
    label,
    path,
    edit: `${file}#${ptr}`,
    ptr,
    type: controlOf(f.type),
    // a link is LinkField (tabs over an input): always a row of its own
    half: f.width === 'half' && f.type !== 'link',
    help: f.help || '',
    ...(f.options ? { options: f.options.map((o) => [o, o]) } : {}),
  };
}

/**
 * The editable fields of one item, one per property of the schema, except the slug (its own
 * input): every image of an images property is one field ("Image 2").
 */
export function itemFields(file, item, i, schema) {
  return (schema.properties || []).flatMap((f) => {
    if (f.key === schema.slug) return [];
    if (f.type !== 'images') return [fieldOf(file, i, [f.key], f)];
    const list = Array.isArray(item?.[f.key]) ? item[f.key] : [];
    return list.map((_, j) =>
      fieldOf(file, i, [f.key, j], { ...f, type: 'image' }, `Image ${j + 1}`),
    );
  });
}

/** The value at `path` in `item` (a field's path from itemFields). */
export const valueAt = (item, path) => path.reduce((v, k) => v?.[k], item);

/** A new item for `list`: the schema's properties empty, a unique slug new-item-N. */
export const newItem = (list, schema) => newItemOf(schema, list);

/**
 * Halves that share a row: of the fields in order, a half next to another half pairs with it;
 * a lone half takes the whole row. Returns the edits of the paired halves.
 */
export function pairedHalves(fields) {
  const out = new Set();
  for (let i = 0; i < fields.length; i++) {
    if (!fields[i].half || !fields[i + 1]?.half) continue;
    out.add(fields[i].edit).add(fields[i + 1].edit);
    i++;
  }
  return out;
}
