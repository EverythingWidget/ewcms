/**
 * Form schemas (#171): one description of a form's fields. A schema says:
 *
 *   { id, title, save, surface?, element?, fields | tabs: [{ id, label, fields }] }
 *
 *   save      where it saves (a content file, or a file and pointer)
 *   surface   how it is drawn: 'inline', 'popup' or 'dialog' (docs/editor.md "Editor forms")
 *   element   a popup's optional corresponding element
 *   field     { pointer, label, type, options?, help?, default?, hints?, half?, list?, items? }
 *             a widget's fields also keep what its field loop needs: propertyType, textual,
 *             errorHint, debounce; a list its item and image; a content setting setting: true
 *   pointer   a JSON pointer into what the form saves
 *   hints     validation hints { min?, max? }: only show a message, never block typing;
 *             ewcms check and Save stay the authority, so a hint carries the same limit the
 *             definition gives the check (min / max on the definition's entry)
 *
 * Editor-level forms are JSON files in the engine: ./<id>.form.schema.json (never under
 * content/). Schema-driven forms come from such a declaration (readFormSchema); data-driven
 * forms (a widget) build the same schema from the content when opened (widgetFormSchema).
 * A field's type is one of the types in ../../render/property-types.js (FORM_FIELD_TYPES).
 */
import { FORM_FIELD_TYPES } from '../../render/property-types.js';
import { pointer } from '../../render/helpers.js';
import { labelOf } from '../../render/schemas.js';
import { widgetType } from '../../widgets/index.js';
import { WIDGET_TABS, layoutOptions } from '../widget-layout.js';
import { registryFields, contentSettings } from '../svelte/fields/content-groups.js';
import { itemFields } from '../svelte/sources/source-items.js';

export const FORM_SCHEMA_SUFFIX = '.form.schema.json';
export const FORM_SURFACES = Object.freeze(['inline', 'popup', 'dialog']);

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** A schema's tabs as the form shows them: two or more tabs, none for one tab (or no tabs). */
export function formTabs(schema) {
  const tabs = Array.isArray(schema?.tabs) ? schema.tabs : [];
  return tabs.length >= 2 ? tabs : [];
}

/** Every field of a schema, tab by tab (a list field's own entry, not its items). */
export function formFields(schema) {
  const tabs = Array.isArray(schema?.tabs) ? schema.tabs : [];
  return [...(schema?.fields || []), ...tabs.flatMap((t) => t?.fields || [])];
}

/**
 * A schema as the form uses it: a single tab's fields become the form's fields, and tabs is
 * what formTabs gives (none for one tab).
 */
export function normalizeFormSchema(schema) {
  const declared = Array.isArray(schema?.tabs) ? schema.tabs : [];
  const rest = { ...(schema || {}) };
  delete rest.tabs;
  const fields =
    declared.length === 1 && !schema?.fields ? declared[0]?.fields || [] : schema?.fields || [];
  return { ...rest, fields, tabs: formTabs(schema) };
}

/** What is wrong with a form schema: messages (an unknown field type, surface, ...). */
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

/** A declared form schema (an object, or its JSON text), normalized. */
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

/** A registry field (content-groups.js registryFields) as a schema field, its pointer from the widget. */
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
    ...pick(c, ['options', 'default', 'help', 'empty']),
    ...hintsOf(c),
  };
}

/** A content setting (contentSettings) as a field: the field loop draws it as a setting row. */
function settingField(c, root, base) {
  return { ...configField(c, root, base), setting: true };
}

/**
 * A widget's form schema, built from its definition and its content when opened (data-driven):
 * the Content tab as the editor's content panel shows it (contentSettings, then the settings,
 * lists expanded from the widget's content), and the Layout tab's own options (layoutOptions).
 * base: the widget's path parts in its file (['sections', i, 'widgets', j]).
 */
export function widgetFormSchema(widget, base = ['sections', 0, 'widgets', 0], file = '') {
  const def = widgetType(widget?.type);
  const root = pointer(base);
  const content = def
    ? [
        ...contentSettings(def.config).map((c) => settingField(c, root, base)),
        ...registryFields(file, base, widget, def).map((f) =>
          f.list ? listField(f, root) : schemaField(f, root),
        ),
      ]
    : [];
  const layout = layoutOptions(def).map((c) => configField(c, root, base));
  const fields = { content, layout };
  return normalizeFormSchema({
    id: widget?.id,
    title: def?.label || 'Unknown type "' + widget?.type + '"',
    save: (file ? file + '#' : '') + root,
    tabs: WIDGET_TABS.map(([id, label]) => ({ id, label, fields: fields[id] || [] })),
  });
}

/**
 * A source item's form schema (#173 Part 4a), built from the source's schema and the item when
 * opened (data-driven, like widgetFormSchema): one field per property (an images property one
 * field per image), saved into the item (file#/items/<index>), drawn inline. key: the property's
 * key (images.1 for an image of a list).
 */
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
