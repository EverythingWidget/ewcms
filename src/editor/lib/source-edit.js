/**
 * What the editor does to a source, as plain functions (the Sources window, the source picker
 * and the server's New source use them; test/source-create.test.mjs):
 *
 *   newSource(name, ids)         the two files of a new source: its items file and its schema
 *   propertyKeyOf(label, keys)   the key a new property gets from its label ("From price" -> fromPrice)
 *   propertyUses(items, p)       how many items hold a value for property `p`
 *   withoutProperty(items, key)  the items without that key
 *   renameItemId(files, ...)     every edit that makes the references to an item follow its new id
 */
import { itemsOf, schemaFile, sourceFile } from '../../render/files.js';
import { blankOf } from '../../render/property-types.js';
import { isObject } from '../../render/is.js';
import { slugify } from '../../render/helpers.js';

/** What a new source starts with: a Title and an Image (more are added in the Properties tab). */
const STARTING_PROPERTIES = [
  { key: 'title', label: 'Title', type: 'text', required: true },
  { key: 'image', label: 'Image', type: 'image' },
];

/** The id a source's name makes ("Treatments" -> "treatments"), a number added when it is taken. */
export function newSourceId(name, taken = []) {
  const base = slugify(name);
  if (!base) return '';
  let id = base;
  for (let n = 2; taken.includes(id); n++) id = `${base}-${n}`;
  return id;
}

/** { id, files } for a new source called `name`; `ids`: the sources there are. null: no name. */
export function newSource(name, ids = []) {
  const label = String(name ?? '').trim();
  const id = newSourceId(label, ids);
  if (!id) return null;
  return {
    id,
    files: {
      [sourceFile(id)]: { version: 1, items: [] },
      [schemaFile(id)]: {
        version: 1,
        label,
        title: 'title',
        properties: structuredClone(STARTING_PROPERTIES),
      },
    },
  };
}

/**
 * The key a new property gets from its label, in camelCase ("From price" -> "fromPrice"), a
 * number added when it is taken. It is fixed once the property is added: templates use it.
 */
export function propertyKeyOf(label, keys = []) {
  const words = slugify(label).split('-').filter(Boolean);
  const camel = words.map((w, i) => (i ? w[0].toUpperCase() + w.slice(1) : w)).join('');
  const base = !camel ? 'property' : /^\d/.test(camel) ? `p${camel}` : camel;
  let key = base === 'id' ? 'idProperty' : base;
  for (let n = 2; keys.includes(key); n++) key = `${base}${n}`;
  return key;
}

/** Does `value` hold something: not empty, and not what a new item starts with for `type`? */
export const holdsData = (value, type) =>
  value !== undefined &&
  value !== null &&
  value !== '' &&
  JSON.stringify(value) !== JSON.stringify(blankOf(type));

/** How many of `items` have a value for property `p` ({ key, type }). */
export const propertyUses = (items, p) =>
  (Array.isArray(items) ? items : []).filter((it) => holdsData(it?.[p.key], p.type)).length;

/** `items` without the key `key`. */
export const withoutProperty = (items, key) =>
  (Array.isArray(items) ? items : []).map((it) => {
    if (!isObject(it) || !(key in it)) return it;
    const { [key]: _gone, ...rest } = it; // eslint-disable-line no-unused-vars
    return rest;
  });

/** The `where` rules of a document, wherever they are: [{ property }] ("part of the URL" or "of the parent"). */
function ruleProperties(data, out = new Set()) {
  if (Array.isArray(data)) data.forEach((v) => ruleProperties(v, out));
  else if (isObject(data)) {
    if (Array.isArray(data.rules))
      for (const r of data.rules)
        if (isObject(r) && typeof r.property === 'string' && ('param' in r || 'parent' in r))
          out.add(r.property);
    for (const v of Object.values(data)) ruleProperties(v, out);
  }
  return out;
}

/**
 * Every edit that makes the references to item `from` of source `source` follow its new id `to`
 * ([{ file, parts, value }]): links to the item ({ item: { source, id } }), widgets showing it
 * ({ source: { mode: 'item', from, id } }) and the values of the properties that match items
 * by id (a rule's property: another source's `person: "noor-vermeer"`). `files`: the content
 * files by name (the editor's store.current). The item's own `id` is not among them.
 */
export function renameItemId(files, source, from, to) {
  const edits = [];
  const matching = new Set();
  for (const data of Object.values(files)) ruleProperties(data, matching);
  const walk = (file, node, parts) => {
    if (Array.isArray(node)) return node.forEach((v, i) => walk(file, v, [...parts, i]));
    if (!isObject(node)) return;
    const link = node.item;
    if (isObject(link) && link.source === source && link.id === from)
      edits.push({ file, parts: [...parts, 'item', 'id'], value: to });
    if (node.mode === 'item' && node.from === source && node.id === from)
      edits.push({ file, parts: [...parts, 'id'], value: to });
    for (const [k, v] of Object.entries(node)) walk(file, v, [...parts, k]);
  };
  for (const [file, data] of Object.entries(files)) {
    if (!isObject(data) || file.endsWith('.schema.json')) continue;
    walk(file, data, []);
    if (!/^sources\/[^/]+\.json$/.test(file)) continue;
    const items = itemsOf(data);
    if (!Array.isArray(items)) continue;
    items.forEach((it, i) => {
      for (const key of matching)
        if (isObject(it) && key !== 'id' && it[key] === from)
          edits.push({ file, parts: ['items', i, key], value: to });
    });
  }
  return edits;
}

/** The types a property can be added with, and their names in the Properties tab (choice needs options: not offered). */
export const PROPERTY_TYPE_NAMES = {
  text: 'Text',
  multiline: 'Multiline',
  number: 'Number',
  image: 'Image',
  images: 'Images',
  link: 'Link',
  boolean: 'Yes / no',
  date: 'Date',
};
