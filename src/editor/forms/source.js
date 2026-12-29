import { readFormSchema } from './schema.js';
import sourcePropertiesSchema from './source-properties.form.schema.json';
import newSourceSchema from './new-source.form.schema.json';
import widgetSourceSchema from './widget-source.form.schema.json';
import listLeadSchema from './list-lead.form.schema.json';
import { schemaFile, sourceFile } from '../../render/content/files.js';
import { sourceOf, widgetFromOf } from '../../render/layout/source.js';
import { showOnlyFields, showOnlyItems, showOnlyValues } from '../../widgets/list/show-only.js';
import { PROPERTY_TYPE_NAMES } from '../lib/source-edit.js';

const SOURCE_PROPERTIES = readFormSchema(sourcePropertiesSchema);
const NEW_SOURCE = readFormSchema(newSourceSchema);
const WIDGET_SOURCE = readFormSchema(widgetSourceSchema);
const LIST_LEAD = readFormSchema(listLeadSchema);

export function widgetSourceFormSchema({
  file,
  base,
  mode,
  options,
  main,
  showMain,
  helpContent,
  hint,
}) {
  const fields = [];
  for (const f of WIDGET_SOURCE.fields) {
    if (f.type === 'source-item') {
      fields.push({ ...f, file, ptr: base + '/source' });
      continue;
    }
    if (f.pointer === '/source') {
      fields.push({
        ...f,
        file,
        ptr: base + '/source',
        value: mode,
        options,
        helpContent,
      });
      continue;
    }
    if (f.pointer === '/main') {
      if (showMain) fields.push({ ...f, file, ptr: '/main', value: main });
      continue;
    }
    if (f.type === 'hint') {
      if (showMain && hint?.text)
        fields.push({
          type: 'hint',
          text: hint.text,
          class: ['widget-source__hint', hint.warn && 'is-warn'],
          hintMargin: 'calc(-1 * var(--space-2)) 0 0',
        });
    }
  }
  return { ...WIDGET_SOURCE, save: file + '#' + base, fields };
}

export function listLeadFormSchema(file, base, templateId, options, live = null) {
  const fields = [];
  for (const f of LIST_LEAD.fields) {
    if (f.info || f.action) {
      fields.push({ ...f });
      continue;
    }
    if (f.type === 'form') {
      fields.push({ ...f, file, ptr: base + (f.pointer === '/' ? '' : f.pointer) });
      continue;
    }
    if (f.pointer === '/config/template') {
      fields.push({
        ...f,
        file,
        ptr: base + f.pointer,
        value: templateId,
        options,
      });
      continue;
    }
    if (f.pointer === '/config/showOnly') {
      fields.push(listShowOnlyField(file, base, f, live));
    }
  }
  return { ...LIST_LEAD, save: file + '#' + base, fields };
}

function listShowOnlyField(file, base, f, live) {
  const source = live ? live.get(file, `${base}/source`) : null;
  const listSource = sourceOf({ source }) ? source : null;
  const listFrom = live ? widgetFromOf(live.content, file, { source: listSource }) : '';
  const schema = listFrom && live ? live.schema(sourceFile(listFrom)) : null;
  const items = listFrom && live ? live.get(sourceFile(listFrom), '/items') : [];
  const list = Array.isArray(items) ? items : [];
  const showOnly = live ? live.get(file, `${base}/config/showOnly`) : null;
  const property = typeof showOnly?.property === 'string' ? showOnly.property : '';
  const value = showOnly?.value ?? '';
  const soFields = showOnlyFields(schema, list);
  const soValues = property ? showOnlyValues(schema, list, property) : [];
  const count = (p, v) => showOnlyItems(list, { property: p, value: v }).length;
  return {
    ...f,
    file,
    left: {
      ...f.left,
      value: property,
      options: [
        { value: '', label: 'All items' },
        ...soFields.map((x) => ({ value: x.key, label: x.label })),
      ],
      file,
    },
    right: {
      ...f.right,
      value: String(value),
      placeholder: property ? 'Pick a value' : '—',
      disabled: !property,
      options: soValues.map((v) => ({ value: v, label: v, hint: `${count(property, v)}` })),
      file,
    },
  };
}

const typeOptions = (current) =>
  Object.entries({
    ...PROPERTY_TYPE_NAMES,
    ...(current && !PROPERTY_TYPE_NAMES[current] ? { [current]: current } : {}),
  });

export function sourcePropertiesFormSchema(sid, index, prop) {
  const file = schemaFile(sid);
  return {
    ...SOURCE_PROPERTIES,
    save: file + '#/properties/' + index,
    fields: SOURCE_PROPERTIES.fields.map((f) => {
      if (f.type === 'hint') return { ...f, text: `Key ${prop.key} · fixed, templates use it` };
      if (f.pointer === '/type') return { ...f, options: typeOptions(prop.type), value: prop.type };
      if (f.pointer === '/label') return { ...f, value: prop.label || '' };
      return f;
    }),
  };
}

export function newSourceFormSchema() {
  return { ...NEW_SOURCE, save: 'new-source.json' };
}
