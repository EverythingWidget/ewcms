import { pointer } from '../../../render/helpers.js';
import { itemsOf, schemaFile, sourceIdOf } from '../../../render/files.js';
import { itemTitle, newItemOf, schemaOf } from '../../../render/schemas.js';
import { controlOf } from '../../../render/property-types.js';
import { asLink } from '../../../render/hrefs.js';

export const linkText = (v) => {
  const l = asLink(v);
  return l?.href ?? l?.page ?? l?.item?.id ?? '';
};

export function schemaFor(store, file) {
  const id = sourceIdOf(file);
  const data = (f) => store.current[f];
  return schemaOf(
    { sources: { [id]: itemsOf(data(file)) }, schemas: { [id]: data(schemaFile(id)) } },
    id,
  );
}

export const itemName = (item, schema) => itemTitle(item, schema) || 'Untitled';

export const itemMeta = (item, schema) =>
  (schema.properties || [])
    .filter((f) => f.list && item?.[f.key] !== undefined && item[f.key] !== '')
    .map((f) => (f.type === 'link' ? linkText(item[f.key]) : item[f.key]))
    .filter((v) => v !== '')
    .join(' · ') ||
  item?.id ||
  '';

export const pad = (i) => String(i + 1).padStart(2, '0');

export { slugify } from '../../../render/helpers.js';

function fieldOf(file, i, path, f, label = f.label) {
  const ptr = pointer(['items', i, ...path]);
  return {
    key: path.join('.'),
    label,
    path,
    edit: `${file}#${ptr}`,
    ptr,
    type: controlOf(f.type),
    half: f.width === 'half' && f.type !== 'link',
    help: f.help || '',
    ...(f.options ? { options: f.options.map((o) => [o, o]) } : {}),
  };
}

export function itemFields(file, item, i, schema) {
  return (schema.properties || []).flatMap((f) => {
    if (f.type !== 'images') return [fieldOf(file, i, [f.key], f)];
    const list = Array.isArray(item?.[f.key]) ? item[f.key] : [];
    return list.map((_, j) =>
      fieldOf(file, i, [f.key, j], { ...f, type: 'image' }, `Image ${j + 1}`),
    );
  });
}

export const valueAt = (item, path) => path.reduce((v, k) => v?.[k], item);

export const newItem = (list, schema) => newItemOf(schema, list);

export function pairedHalves(fields) {
  const out = new Set();
  for (let i = 0; i < fields.length; i++) {
    if (!fields[i].half || !fields[i + 1]?.half) continue;
    out.add(fields[i].edit).add(fields[i + 1].edit);
    i++;
  }
  return out;
}

/**
 * Items made from images (#60): one new item per image, in the order picked, its first image
 * property (type image) set to the image. The title stays the new item's own.
 */
export function itemsFromImages(list, schema, keys) {
  const imageKey = (schema?.properties || []).find((f) => f.type === 'image')?.key;
  const out = [...list];
  for (const k of keys) {
    const item = newItemOf(schema, out);
    if (imageKey) item[imageKey] = k;
    out.push(item);
  }
  return out;
}

/** The source's first image property (type image), '' when it has none. */
export const imagePropertyOf = (schema) =>
  (schema?.properties || []).find((f) => f.type === 'image')?.key || '';
