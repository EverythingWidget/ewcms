// A hint only shows a message, never blocks typing. The check and Save stay the authority,
// so a hint carries the same limit the definition gives the check.
import { FORM_FIELD_TYPES } from '../../render/content/property-types.js';
import { pointer } from '../../render/helpers.js';
import { labelOf } from '../../render/content/schemas.js';
import { widgetType } from '../../widgets/index.js';
import { layoutOptions, boxLabels } from '../lib/widget-layout.js';
import { WIDGET_TABS, GAP_TAB } from './widget-tabs.js';
import { registryFields, contentSettings } from '../svelte/fields/content-groups.js';
import { itemFields } from '../svelte/sources/source-items.js';
import { fillOf, placeOfBox, placementOf, placesOf } from '../../render/layout/place.js';
import { SHOW_ON, showOnOf } from '../../render/layout/grid.js';
import { sizeOf } from '../../render/layout/index.js';
import widgetLayoutSchema from './widget-layout.form.schema.json';

export const FORM_SCHEMA_SUFFIX = '.form.schema.json';
export const FORM_SURFACES = Object.freeze(['inline', 'popup', 'dialog']);
export const FORM_PRIMITIVES = Object.freeze(['heading', 'hint', 'collapsible']);

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

export function formTabs(schema) {
  const tabs = Array.isArray(schema?.tabs) ? schema.tabs : [];
  return tabs.length >= 2 ? tabs : [];
}

const flattenFields = (fields) =>
  (fields || []).flatMap((f) =>
    f?.type === 'collapsible'
      ? [f, ...flattenFields(f.fields)]
      : f?.type === 'match'
        ? [f, f.left, f.right].filter(Boolean)
        : [f],
  );

export function formFields(schema) {
  const tabs = Array.isArray(schema?.tabs) ? schema.tabs : [];
  return flattenFields([...(schema?.fields || []), ...tabs.flatMap((t) => t?.fields || [])]);
}

export function normalizeFormSchema(schema) {
  const declared = Array.isArray(schema?.tabs) ? schema.tabs : [];
  const rest = { ...(schema || {}) };
  delete rest.tabs;
  const fields =
    declared.length === 1 && !schema?.fields ? declared[0]?.fields || [] : schema?.fields || [];
  return { ...rest, fields, tabs: formTabs(schema) };
}

export function formSchemaProblems(schema, where = 'form schema') {
  if (!isObj(schema)) return [where + ' must be an object'];
  const out = [];
  if (typeof schema.id !== 'string' || !schema.id) out.push(where + ': "id" must be a text');
  if (typeof schema.title !== 'string' || !schema.title)
    out.push(where + ': "title" must be a text');
  if (schema.surface !== undefined && !FORM_SURFACES.includes(schema.surface))
    out.push(where + ': "surface" must be one of ' + FORM_SURFACES.join(', '));
  const field = (f, at) => {
    if (!isObj(f)) return out.push(where + ': ' + at + ' must be a field (an object)');
    if (typeof f.slot === 'string' && f.slot) return;
    if (f.type === 'heading') {
      if (typeof f.label !== 'string' || !f.label)
        out.push(where + ': ' + at + ' heading needs a "label"');
      return;
    }
    if (f.type === 'hint') {
      if (typeof f.text !== 'string' || !f.text)
        out.push(where + ': ' + at + ' hint needs a "text"');
      return;
    }
    if (f.type === 'collapsible') {
      if (typeof f.label !== 'string' || !f.label)
        out.push(where + ': ' + at + ' collapsible needs a "label"');
      if (!Array.isArray(f.fields)) out.push(where + ': ' + at + ' collapsible needs "fields"');
      else f.fields.forEach((s, i) => field(s, at + ' field ' + (i + 1)));
      return;
    }
    if (typeof f.pointer !== 'string' || !f.pointer.startsWith('/'))
      out.push(where + ': ' + at + ' needs a "pointer" (a JSON pointer, "/...")');
    if (f.list) {
      if (Array.isArray(f.list)) f.list.forEach((s, i) => field(s, at + ' list ' + (i + 1)));
      return;
    }
    const type = f.type ?? 'text';
    if (!FORM_FIELD_TYPES.includes(type))
      out.push(where + ': ' + at + ' has an unknown field type "' + type + '"');
    if (f.hints !== undefined && !isObj(f.hints))
      out.push(where + ': ' + at + ' "hints" must be an object { min, max }');
    if (Array.isArray(f.options))
      f.options.forEach((o, j) => {
        const drawn = Array.isArray(o) ? o[2]?.drawn : undefined;
        if (drawn !== undefined && (typeof drawn !== 'string' || !drawn))
          out.push(where + ': ' + at + ' option ' + (j + 1) + ' "drawn" must be a text');
      });
  };
  if (Array.isArray(schema.fields)) schema.fields.forEach((f, i) => field(f, 'field ' + (i + 1)));
  if (Array.isArray(schema.tabs))
    schema.tabs.forEach((t, i) => {
      if (!isObj(t) || typeof t.id !== 'string' || !t.id)
        return out.push(where + ': tab ' + (i + 1) + ' needs an "id"');
      (Array.isArray(t.fields) ? t.fields : []).forEach((f, j) =>
        field(f, 'tab "' + t.id + '" field ' + (j + 1)),
      );
    });
  return out;
}

export function readFormSchema(input) {
  return normalizeFormSchema(typeof input === 'string' ? JSON.parse(input) : input);
}

const hintsOf = (d) => {
  const h = {};
  if (typeof d?.min === 'number') h.min = d.min;
  if (typeof d?.max === 'number') h.max = d.max;
  return Object.keys(h).length ? { hints: h } : {};
};

const pick = (o, keys) =>
  Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));

function schemaField(f, root) {
  return {
    pointer: f.ptr.slice(root.length) || '/',
    label: f.label,
    type: f.type,
    ...pick(f, ['options', 'unset', 'propertyType', 'textual', 'errorHint', 'debounce']),
    ...(f.half ? { half: true } : {}),
  };
}

function listField(l, root) {
  return {
    pointer: l.ptr.slice(root.length),
    label: l.label,
    list: true,
    item: l.item,
    image: l.image,
    items: l.items.map((subs) => subs.map((f) => schemaField(f, root))),
  };
}

function configField(c, root, base) {
  return {
    pointer: pointer([...base, 'config', c.key]).slice(root.length),
    label: c.label ?? labelOf(c.key),
    type: c.type || 'text',
    ...pick(c, ['options', 'default', 'help', 'empty', 'min', 'max', 'step', 'when']),
    ...(c.width === 'half' ? { half: true } : {}),
    ...(c.default !== undefined && (c.type === 'seg' || c.type === 'number')
      ? { unset: c.default }
      : {}),
    ...hintsOf(c),
  };
}

function settingField(c, root, base) {
  return { ...configField(c, root, base), setting: true };
}

const WIDGET_LAYOUT = readFormSchema(widgetLayoutSchema);

function widgetLayoutFields(widget, def, root, base) {
  const p = placementOf(def);
  const options = layoutOptions(def).map((c) => configField(c, root, base));
  const fields = [];
  for (const f of WIDGET_LAYOUT.fields) {
    if (f.slot === 'layoutOptions') {
      fields.push(...options);
      continue;
    }
    if (f.pointer === '/size') {
      if (def?.size !== false)
        fields.push({
          ...f,
          value: sizeOf(widget),
          aspect: widget?.aspect || '4:5',
        });
      continue;
    }
    if (f.pointer === '/layout') {
      if (def?.size !== false) fields.push({ ...f });
      continue;
    }
    if (f.pointer === '/box') {
      if (p?.box)
        fields.push({
          ...f,
          options: boxLabels(p).map(([value, text]) => [value, text]),
          value: fillOf(widget) ? 'fill' : 'fit',
          unset: p.fill ? 'fill' : 'fit',
        });
      continue;
    }
    if (f.pointer === '/place') {
      if (p)
        fields.push({
          ...f,
          options: placesOf(p),
          axes: p.axes,
          value: placeOfBox(widget),
          unset: p.place,
          disabled: fillOf(widget) && !p.media,
        });
      continue;
    }
    if (f.pointer === '/showOn') {
      fields.push({
        ...f,
        options: f.options.filter(([v]) => SHOW_ON.includes(v)),
        value: showOnOf(widget),
      });
      continue;
    }
    fields.push({ ...f });
  }
  return fields;
}

export function widgetFormSchema(widget, base = ['sections', 0, 'widgets', 0], file = '') {
  const def = widgetType(widget?.type);
  const root = pointer(base);
  const content = def
    ? [
        { slot: 'lead' },
        ...contentSettings(def.config).map((c) => settingField(c, root, base)),
        ...registryFields(file, base, widget, def).map((f) =>
          f.list ? listField(f, root) : schemaField(f, root),
        ),
      ]
    : [];
  const layout = widgetLayoutFields(widget, def, root, base);
  const gap = (def?.config || []).filter((c) => c.tab === GAP_TAB[0]);
  const fields = { content, layout };
  const tabs = gap.length ? [...WIDGET_TABS, GAP_TAB] : WIDGET_TABS;
  fields[GAP_TAB[0]] = gap.map((c) => configField(c, root, base));
  return normalizeFormSchema({
    id: widget?.id,
    title: def?.label || 'Unknown type "' + widget?.type + '"',
    save: (file ? file + '#' : '') + root,
    tabs: tabs.map(([id, label]) => ({ id, label, fields: fields[id] || [] })),
  });
}

export function sourceItemFormSchema(file, item, index, sourceSchema) {
  const root = '/items/' + index;
  const fields = itemFields(file, item, index, sourceSchema || {}).map((f) => ({
    pointer: f.ptr.slice(root.length),
    key: f.key,
    label: f.label,
    type: f.type,
    ...pick(f, ['options', 'help']),
    ...(f.half ? { half: true } : {}),
  }));
  const sid = file.replace(/^sources\//, '').replace(/\.json$/, '');
  return normalizeFormSchema({
    id: 'source/' + sid + '/items/' + (item?.id || String(index + 1)),
    title: 'Source item',
    save: file + '#' + root,
    surface: 'inline',
    fields,
  });
}
