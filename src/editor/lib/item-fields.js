import { pointer } from '../../render/helpers.js';
import { controlOf } from '../../render/content/property-types.js';

function fieldOf(file, i, path, f, label = f.label) {
  const ptr = pointer(['items', i, ...path]);
  return {
    key: path.join('.'),
    label,
    path,
    edit: `${file}#${ptr}`,
    ptr,
    type: controlOf(f.type),
    half: f.width === 'half' && f.type !== 'link' && f.type !== 'rich',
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
