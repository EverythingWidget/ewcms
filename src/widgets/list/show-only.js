import { isObject } from '../../render/is.js';
import { PROPERTY_TYPES } from '../../render/content/property-types.js';

const PICKABLE = Object.keys(PROPERTY_TYPES).filter((t) => PROPERTY_TYPES[t].pickable);

export function showOnlyOf(widget) {
  const s = widget?.config?.showOnly;
  if (!isObject(s) || typeof s.property !== 'string' || !s.property) return null;
  if (s.value === undefined || s.value === null || s.value === '') return null;
  return { property: s.property, value: String(s.value) };
}

const matches = (it, { property, value }) => {
  const v = it?.[property];
  return Array.isArray(v) ? v.some((x) => String(x) === value) : v != null && String(v) === value;
};

export function showOnlyItems(items, showOnly) {
  return showOnly && Array.isArray(items) ? items.filter((it) => matches(it, showOnly)) : items;
}

export function showOnlyProblem(s) {
  if (s === undefined) return null;
  if (!isObject(s))
    return 'config.showOnly must be { "property": "<property>", "value": "<value>" }';
  const extra = Object.keys(s).filter((k) => k !== 'property' && k !== 'value');
  if (extra.length) return `config.showOnly has no "${extra[0]}" (one property and one value)`;
  if (typeof s.property !== 'string') return 'config.showOnly.property must be a property name';
  if (s.value !== undefined && !['string', 'number', 'boolean'].includes(typeof s.value))
    return 'config.showOnly.value must be a text, number or true / false';
  return null;
}

export function showOnlyFields(schema, items = []) {
  const props = Array.isArray(schema?.properties) ? schema.properties : null;
  if (props?.length)
    return props
      .filter((p) => typeof p?.key === 'string' && PICKABLE.includes(p.type || 'text'))
      .map((p) => ({ key: p.key, label: p.label || p.key }));
  const keys = [];
  for (const it of Array.isArray(items) ? items : [])
    for (const [k, v] of Object.entries(isObject(it) ? it : {}))
      if (k !== 'id' && !keys.includes(k) && ['string', 'number', 'boolean'].includes(typeof v))
        keys.push(k);
  return keys.map((key) => ({ key, label: key }));
}

export function showOnlyValues(schema, items, property) {
  const prop = (schema?.properties || []).find((p) => p?.key === property);
  const out = (Array.isArray(prop?.options) ? prop.options : []).map((o) =>
    String(isObject(o) ? o.value : o),
  );
  const found = new Set();
  for (const it of Array.isArray(items) ? items : []) {
    const v = it?.[property];
    for (const x of Array.isArray(v) ? v : [v])
      if (x != null && x !== '' && typeof x !== 'object') found.add(String(x));
  }
  return [...out, ...[...found].filter((v) => !out.includes(v)).sort((a, b) => a.localeCompare(b))];
}
