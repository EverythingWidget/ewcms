import { itemsOf, schemaFile, sourceIdOf } from '../../../render/content/files.js';
import { itemTitle, newItemOf, schemaOf } from '../../../render/content/schemas.js';
import { asLink } from '../../../render/hrefs.js';
import { plainText } from '../../../render/text.js';
import { itemFields } from '../../lib/item-fields.js';

export { itemFields };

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
    .map((f) =>
      f.type === 'link'
        ? linkText(item[f.key])
        : f.type === 'rich'
          ? plainText(item[f.key]).trim()
          : item[f.key],
    )
    .filter((v) => v !== '')
    .join(' · ') ||
  item?.id ||
  '';

export const pad = (i) => String(i + 1).padStart(2, '0');

export { slugify } from '../../../render/helpers.js';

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

export const imagePropertyOf = (schema) =>
  (schema?.properties || []).find((f) => f.type === 'image')?.key || '';
