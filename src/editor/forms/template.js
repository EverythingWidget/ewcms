import { readFormSchema } from './schema.js';
import templateWidget from './template-widget.form.schema.json';
import templateCols from './template-cols.form.schema.json';
import { sourceIds as sourceIdsOf, templateIdOf } from '../../render/content/files.js';
import { schemaOf } from '../../render/content/schemas.js';
import { sampleSource } from '../../widgets/list/template-preview.js';
import { templateFields, widgetType } from '../../widgets/index.js';
import { innerChoice, innerTemplates } from '../../widgets/list/nested.js';
import { templatePickerGroups } from '../../widgets/list/presets.js';
import { ITEMS_FROM, TEMPLATE_MISSING, templateProperties } from '../lib/item-template.js';
import { ITEM_LINK, itemSubPages } from '../../widgets/list/item-link.js';
import { itemSection } from '../../widgets/list/item-grid.js';

const TEMPLATE_WIDGET = readFormSchema(templateWidget);
const TEMPLATE_COLS = readFormSchema(templateCols);

export function templateColsFormSchema(file, columns) {
  return {
    ...TEMPLATE_COLS,
    save: file,
    fields: TEMPLATE_COLS.fields.map((f) => ({ ...f, value: String(columns) })),
  };
}

const atPath = (obj, path) => path.split('/').reduce((o, k) => o?.[k], obj);

function templateOptionsOf(name, empty, ctx) {
  const blank = empty != null ? [['', empty]] : [];
  if (Array.isArray(name)) return [...blank, ...name];
  if (name === 'itemsFrom') return ITEMS_FROM;
  if (name === 'listProps')
    return ctx.listProps.length ? ctx.listProps : [['', 'No list property in the sample']];
  if (name === 'sources')
    return ctx.sourceIds.map((n) => [n, schemaOf(ctx.live.content, n)?.label || n]);
  if (name === 'innerTemplates') return ctx.innerOptions;
  if (name === 'detailsTemplates') return [...blank, ...ctx.detailsOptions];
  if (name === 'propertiesOrSummary')
    return [['', 'What the summary shows'], ...ctx.properties.map((x) => [x.value, x.label])];
  return blank;
}

function templateFieldValue(f, w) {
  if (f.itemLinkChoice && w.itemLink === true) return [{ property: ITEM_LINK }];
  if (typeof f.value === 'function') return f.value(w);
  return atPath(w, f.key);
}

export function templateWidgetFormSchema(file, base, widget, extra = {}) {
  const { join = false, live = null } = extra;
  const w = widget || {};
  const fields = [];
  for (const f of TEMPLATE_WIDGET.fields) {
    if (f.pointer === '/join' && !join) continue;
    if (f.pointer === '/config/missing' && !(live && widgetType(w.type)?.inTemplate?.missing))
      continue;
    if (f.pointer === '/sub') continue;
    if (f.pointer === '/role') {
      fields.push({ ...f, file, ptr: base + f.pointer, value: w.role || '' });
      continue;
    }
    if (f.pointer === '/join') {
      fields.push({ ...f, file, ptr: base + f.pointer, value: w.join });
      continue;
    }
    if (f.pointer === '/config/missing') {
      fields.push({
        ...f,
        file,
        ptr: base + f.pointer,
        value: w.config?.missing || '',
        options: TEMPLATE_MISSING,
      });
      continue;
    }
  }
  if (live) fields.push(...templateWidgetFields(file, base, w, live));
  return { ...TEMPLATE_WIDGET, save: file + '#' + base, fields };
}

function templateSubField(file, base, w, live) {
  const sub = TEMPLATE_WIDGET.fields.find((x) => x.pointer === '/sub');
  const from = sampleSource(live.content, live.current(file));
  const subPages = itemSubPages(live.content, from);
  const options = [['', 'None (item page)'], ...subPages.map((p) => [p.pid, p.title])];
  if (w.sub && !subPages.some((p) => p.pid === w.sub))
    options.push([w.sub, `Missing page (${w.sub})`]);
  return {
    ...sub,
    file,
    ptr: base + sub.pointer,
    value: w.sub || '',
    options,
    hint:
      w.sub && !subPages.some((p) => p.pid === w.sub)
        ? 'This sub-page was deleted or is not under this source’s item page'
        : subPages.length
          ? 'Opens a fixed page under each item’s page'
          : 'Add a sub-page under this source’s [param] page to link to it',
  };
}

function templateWidgetFields(file, base, w, live) {
  const tpl = live.current(file) || {};
  const id = templateIdOf(file) || '';
  const from = sampleSource(live.content, tpl);
  const schema = from ? schemaOf(live.content, from) : null;
  const own = (schema?.properties || []).map((p) => p.key);
  const widgets = Array.isArray(itemSection(tpl)?.widgets) ? itemSection(tpl).widgets : [];
  const used = templateProperties(widgets);
  const EXTRA = [
    { value: 'number', label: 'Number (01, 02 …)' },
    { value: 'back', label: 'Back (the page around it)' },
  ];
  const properties = [
    ...[...new Set([...own, ...used])]
      .filter((k) => !EXTRA.some((x) => x.value === k) || own.includes(k))
      .map((k) => ({ value: k, label: k })),
    ...EXTRA.filter((x) => !own.includes(x.value)),
  ];
  const names = new Set(properties.map((x) => x.value));
  const templates = live.content?.templates || {};
  const outer =
    Object.entries(templates).find(([, t]) => innerTemplates(t).includes(id))?.[0] || '';
  const parentFrom = outer ? sampleSource(live.content, templates[outer]) : '';
  const parentKeys = parentFrom
    ? (schemaOf(live.content, parentFrom)?.properties || []).map((p) => p.key)
    : [];
  const allProperties = [
    ...properties,
    ...parentKeys.map((k) => ({ value: `parent:${k}`, label: `parent: ${k}` })),
  ];
  const listProps = (schema?.properties || [])
    .filter(
      (p) =>
        p.type === 'images' || (from && Array.isArray(live.content.sources[from]?.[0]?.[p.key])),
    )
    .map((p) => [p.key, p.label || p.key]);
  const sourceIds = sourceIdsOf(live.store.current);
  const propsOf = (src) =>
    (schemaOf(live.content, src)?.properties || []).map((p) => [p.key, p.label || p.key]);
  const innerOptions = templatePickerGroups(
    Object.entries(templates)
      .filter(([t]) => t !== id && innerChoice(templates, id, t) !== 'loop')
      .map(([t, tp]) => {
        const choice = innerChoice(templates, id, t);
        const o = { value: t, label: tp.name || t };
        if (choice === 'deep')
          return { ...o, disabled: true, hint: 'It holds a list: a third level' };
        if (choice === 'opens')
          return { ...o, disabled: true, hint: 'Its items open: not inside a List' };
        return o;
      }),
  );
  const detailsOptions = Object.entries(templates)
    .filter(([t]) => t !== id)
    .map(([t, tp]) =>
      itemSection(tp)?.widgets?.some?.((x) => widgetType(x?.type)?.templateOnly)
        ? [t, tp.name || t, { disabled: true, hint: 'It has Summary and details of its own' }]
        : [t, tp.name || t],
    );
  const ctx = { live, listProps, sourceIds, innerOptions, detailsOptions, properties };
  const linkProperties = [
    { value: ITEM_LINK, label: 'Item’s link', choice: true },
    ...allProperties,
  ];
  const out = [];
  for (const f of templateFields(widgetType(w.type))) {
    if (f.type === 'match') {
      const src = w.source || {};
      const mode = src.mode === 'item' ? 'all' : src.mode;
      const disabled = mode !== 'match';
      out.push({
        pointer: '/source/where',
        type: 'match',
        between: f.between,
        align: 'end',
        disabled,
        file,
        left: {
          pointer: '/source/where/rules/0/property',
          label: f.theirs,
          type: 'select',
          value: src.where?.rules?.[0]?.property || '',
          options: propsOf(src.from),
          disabled,
          write: 'template-match',
          matchKey: 'property',
          file,
        },
        right: {
          pointer: '/source/where/rules/0/parent',
          label: f.ours,
          type: 'select',
          value: src.where?.rules?.[0]?.parent || '',
          options: propsOf(from),
          disabled,
          write: 'template-match',
          matchKey: 'parent',
          file,
        },
      });
      continue;
    }
    const pointer = '/' + f.key;
    const disabled = typeof f.disabled === 'function' ? f.disabled(w) : !!f.disabled;
    const hint = typeof f.help === 'function' ? f.help(w) : f.help;
    const field = {
      pointer,
      label: f.label,
      type: f.type || 'text',
      file,
      value: templateFieldValue(f, w),
      options: templateOptionsOf(f.options, f.empty, ctx),
      disabled,
      hint,
      structure: !!f.structure,
      writeValue: f.write,
      write: f.itemLinkChoice
        ? 'template-item-link'
        : f.replace === 'source'
          ? 'template-inner-source'
          : 'template-value',
    };
    if (f.properties) {
      field.properties = f.itemLinkChoice ? linkProperties : allProperties;
      field.names = names;
      field.formats = true;
      field.itemLabel = from || '';
    }
    out.push(field);
    if (f.editTemplate) {
      out.push({ action: 'duplicate-template', half: true });
      out.push({ action: 'edit-template', half: true });
    }
    if (f.itemLinkChoice && w.itemLink === true) out.push(templateSubField(file, base, w, live));
  }
  return out;
}
