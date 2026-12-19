import { itemsOf, schemaFile, sourceFile } from '../../render/content/files.js';
import { PROPERTY_TYPES, blankOf } from '../../render/content/property-types.js';
import { isObject } from '../../render/is.js';
import { slugify } from '../../render/helpers.js';

const STARTING_PROPERTIES = [
  { key: 'title', label: 'Title', type: 'text', required: true },
  { key: 'image', label: 'Image', type: 'image' },
];

export function newSourceId(name, taken = []) {
  const base = slugify(name);
  if (!base) return '';
  let id = base;
  for (let n = 2; taken.includes(id); n++) id = `${base}-${n}`;
  return id;
}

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

// Fixed once the property is added: templates use the key.
export function propertyKeyOf(label, keys = []) {
  const words = slugify(label).split('-').filter(Boolean);
  const camel = words.map((w, i) => (i ? w[0].toUpperCase() + w.slice(1) : w)).join('');
  const base = !camel ? 'property' : /^\d/.test(camel) ? `p${camel}` : camel;
  let key = base === 'id' ? 'idProperty' : base;
  for (let n = 2; keys.includes(key); n++) key = `${base}${n}`;
  return key;
}

export const holdsData = (value, type) =>
  value !== undefined &&
  value !== null &&
  value !== '' &&
  JSON.stringify(value) !== JSON.stringify(blankOf(type));

export const propertyUses = (items, p) =>
  (Array.isArray(items) ? items : []).filter((it) => holdsData(it?.[p.key], p.type)).length;

export const withoutProperty = (items, key) =>
  (Array.isArray(items) ? items : []).map((it) => {
    if (!isObject(it) || !(key in it)) return it;
    const { [key]: _gone, ...rest } = it; // eslint-disable-line no-unused-vars
    return rest;
  });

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

export const PROPERTY_TYPE_NAMES = Object.fromEntries(
  Object.entries(PROPERTY_TYPES)
    .filter(([, t]) => t.label)
    .map(([name, t]) => [name, t.label]),
);
