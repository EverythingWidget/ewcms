// A hint only shows a message, never blocks typing. The check and Save stay the authority,
// so a hint carries the same limit the definition gives the check.
import { checkFormEntry, formEntryKinds, FORM_GENERATED } from './entries.js';
import { pointer } from '../../render/helpers.js';
import { labelOf } from '../../render/content/schemas.js';
import { widgetType } from '../../widgets/index.js';
import { layoutOptions, boxLabels } from '../lib/widget-layout.js';
import { WIDGET_TABS, GAP_TAB } from './widget-tabs.js';
import { registryFields, contentSettings } from '../lib/content-fields.js';
import { itemFields } from '../lib/item-fields.js';
import { fillOf, placeOfBox, placementOf, placesOf } from '../../render/layout/place.js';
import { SHOW_ON, showOnOf } from '../../render/layout/grid.js';
import { sizeOf } from '../../render/layout/index.js';
import widgetLayoutSchema from './widget-layout.form.schema.json';
import { FORM_CATALOG } from './catalog.js';

export const FORM_SCHEMA_SUFFIX = '.form.schema.json';
const FORM_SURFACES = Object.freeze(['inline', 'popup', 'dialog']);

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
        : f?.list && Array.isArray(f.list)
          ? [f, ...flattenFields(f.list)]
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

const embedsOf = (schema) =>
  formFields(schema)
    .filter((f) => f?.type === 'form' && typeof f.form === 'string')
    .map((f) => f.form);

function embedCycle(id, seen = []) {
  if (FORM_GENERATED.includes(id)) return false;
  if (seen.includes(id)) return true;
  const schema = FORM_CATALOG[id];
  if (!schema) return false;
  return embedsOf(schema).some((next) => embedCycle(next, [...seen, id]));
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
    if (f.slot !== undefined) out.push(where + ': ' + at + ' must not have "slot"');
    if (f.nest !== undefined) out.push(where + ': ' + at + ' must not have "nest"');
    if (formEntryKinds(f).length !== 1)
      out.push(where + ': ' + at + ' must be exactly one of field, info, action or layout');
    checkFormEntry(f, at, where, out, { schema, walk: field, embedCycle });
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

function phoneConfigField(c, root, base, widget, file, live) {
  const phone = c.phone;
  const key = phone.key;
  const own = widget?.config?.[key];
  const desktop = widget?.config?.[c.key];
  const fallback =
    desktop !== undefined
      ? desktop
      : phone.default !== undefined
        ? phone.default
        : c.default !== undefined
          ? c.default
          : c.type === 'number'
            ? 0
            : '';
  const field = {
    pointer: pointer([...base, 'config', key]).slice(root.length),
    label: phone.label ?? labelOf(key),
    type: phone.type || c.type || 'text',
    ...pick({ ...c, ...phone }, ['options', 'default', 'help', 'empty', 'min', 'max', 'step', 'when']),
    ...(c.width === 'half' ? { half: true } : {}),
    value: own !== undefined ? own : fallback,
    ...hintsOf({ min: phone.min ?? c.min, max: phone.max ?? c.max }),
  };
  if (key === 'phoneGap' && live)
    field.reset = {
      on: own !== undefined,
      run: () =>
        live.store.set(file, pointer([...base, 'config', key]), undefined, { source: 'panel' }),
      title: 'Reset phone space between items (follow the desktop)',
      label: 'Reset phone space between items',
    };
  return field;
}

const WIDGET_LAYOUT = readFormSchema(widgetLayoutSchema);

function widgetLayoutFields(widget, def, root, base, file, phone, live) {
  const p = placementOf(def);
  const options = layoutOptions(def).map((c) =>
    phone && c.phone ? phoneConfigField(c, root, base, widget, file, live) : configField(c, root, base),
  );
  const fields = [];
  for (const f of WIDGET_LAYOUT.fields) {
    if (f.generated) {
      fields.push(...options);
      continue;
    }
    if (f.action === 'layer') {
      fields.push({ ...f, half: !!p });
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

export function widgetFormSchema(
  widget,
  base = ['sections', 0, 'widgets', 0],
  file = '',
  phone = false,
  live = null,
) {
  const def = widgetType(widget?.type);
  const root = pointer(base);
  const registered = def
    ? registryFields(file, base, widget, def).map((f) =>
        f.list ? listField(f, root) : schemaField(f, root),
      )
    : [];
  const showLead =
    !!def &&
    !def.pageItem &&
    !!(
      def.list ||
      def.item ||
      def.listLead ||
      (!def.tableSettings && registered.some((f) => f.propertyType)) ||
      widget?.source
    );
  const content = def
    ? [
        ...(def.hint ? [{ type: 'hint', text: def.hint }] : []),
        ...(showLead
          ? [
              def.listLead
                ? { type: 'form', form: 'list-lead', pointer: '/' }
                : { type: 'form', form: 'widget-source', pointer: '/source' },
            ]
          : []),
        ...contentSettings(def.config).map((c) => configField(c, root, base)),
        ...registered,
        ...(def.tableSettings
          ? [
              { info: 'table-size' },
              { action: 'add-table-row', half: true },
              { action: 'add-table-column', half: true },
            ]
          : []),
      ]
    : [];
  const layout = widgetLayoutFields(widget, def, root, base, file, phone, live);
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
