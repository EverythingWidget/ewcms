import { pointer } from '../../render/helpers.js';
import { labelOf } from '../../render/content/schemas.js';
import { propertyTypeOf } from '../../render/layout/bindings.js';
import { TEXT_TYPES } from '../../render/content/property-types.js';

export function registryFields(file, base, s, t) {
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
      propertyType: whole
        ? propertyTypeOf(def)
        : sub && TEXT_TYPES.includes(def.type || 'text')
          ? def.type || 'text'
          : null,
      textual: TEXT_TYPES.includes(def.type || 'text'),
    };
  };
  return (t.settings || [])
    .filter((f) => !f.hidden)
    .map((f) => {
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

export const contentSettings = (config) =>
  (Array.isArray(config) ? config : []).filter(
    (c) =>
      c.tab !== 'layout' &&
      c.tab !== 'gap' &&
      c.key !== 'custom' &&
      c.key !== 'items' &&
      !c.lead &&
      !c.list &&
      (c.type === 'source' || c.type === 'link' || c.options || c.type === 'boolean'),
  );
