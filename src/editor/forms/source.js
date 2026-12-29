import { readFormSchema } from './schema.js';
import sourcePropertiesSchema from './source-properties.form.schema.json';
import newSourceSchema from './new-source.form.schema.json';
import widgetSourceSchema from './widget-source.form.schema.json';
import listLeadSchema from './list-lead.form.schema.json';
import {
  hasParam,
  pageIdOf,
  paramsOf,
  schemaFile,
  sourceFile,
} from '../../render/content/files.js';
import {
  mainProblem,
  pageSourceOf,
  sourceOf,
  urlSource,
  widgetFromOf,
  widgetItems,
} from '../../render/layout/source.js';
import { isPropertySegment, isSegments, segmentText } from '../../render/layout/segments.js';
import { openItemDialog } from '../svelte/dialogs/dialogs.svelte.js';
import { schemaFor, itemName } from '../svelte/sources/source-items.js';
import { itemEdit } from '../lib/item-section.js';
import { showOnlyFields, showOnlyItems, showOnlyValues } from '../../widgets/list/show-only.js';
import { PROPERTY_TYPE_NAMES } from '../lib/source-edit.js';
import { PRESETS, templatePickerGroups } from '../../widgets/list/presets.js';
import { widgetType } from '../../widgets/index.js';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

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
    const next = { ...f, file, ptr: f.pointer ? base + f.pointer : base };
    if (f.type === 'source-item') {
      fields.push({ ...next, ptr: base + '/source' });
      continue;
    }
    if (f.pointer === '/source') {
      fields.push({ ...next, value: mode, options, helpContent });
      continue;
    }
    if (f.pointer === '/main') {
      if (showMain) fields.push({ ...next, ptr: '/main', widgetPtr: base, value: main });
      continue;
    }
    if (f.type === 'hint') {
      if (showMain && hint?.text)
        fields.push({
          type: 'hint',
          text: hint.text,
          class: ['widget-source__hint', hint.warn && 'is-warn'],
          hintMargin: 'calc(-1 * var(--space-2)) 0 0',
          hintColor: hint.warn ? 'var(--c-notice)' : undefined,
        });
    }
  }
  return { ...WIDGET_SOURCE, save: file + '#' + base, fields };
}

export function listLeadFormSchema(file, base, templateId, options, live = null) {
  const fields = LIST_LEAD.fields.map((f) => {
    if (f.info || f.action) return { ...f };
    const next = {
      ...f,
      file,
      ptr: f.pointer ? base + (f.pointer === '/' ? '' : f.pointer) : base,
    };
    if (f.pointer === '/config/template') return { ...next, value: templateId, options };
    if (f.pointer === '/config/showOnly') return listShowOnlyField(file, base, next, live);
    return next;
  });
  return { ...LIST_LEAD, save: file + '#' + base, fields };
}

export function listLeadLiveSchema(live, file, base) {
  const templateId = live.get(file, `${base}/config/template`) || PRESETS[0].id;
  const own = Object.entries(live.content?.templates || {})
    .map(([id, tpl]) => ({ value: id, label: tpl?.name || id }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const schema = listLeadFormSchema(file, base, templateId, templatePickerGroups(own), live);
  return {
    ...schema,
    fields: schema.fields.map((f) =>
      f.pointer === '/config/showOnly'
        ? {
            ...f,
            helpContent:
              'Show only: of the source’s items, only those whose property has the value you pick (one property, one value). All items shows every item. Changing the items in Sources changes what the List shows.',
          }
        : f,
    ),
  };
}

const NO_PARAMS = 'This page’s slug has no params to match';
const NO_SOURCES = 'No sources yet: make one with A source on a List, or in Sources (Areas)';

export function widgetSourceLiveSchema(live, file, base, sourceIds = []) {
  const widget = live.get(file, base) || {};
  const list = !!widgetType(widget.type)?.list;
  const pageId = pageIdOf(file, live.files) || '';
  const params = hasParam(pageId) ? paramsOf(pageId) : [];
  const source = sourceOf({ source: live.get(file, `${base}/source`) })
    ? live.get(file, `${base}/source`)
    : null;
  const mode = source?.mode ?? 'none';
  const mainId = live.get(file, '/main');
  const id = widget.id;
  const isMain = params.length > 0 && mainId === id;
  const problem = isMain ? mainProblem(live.content, pageId) : null;
  const built =
    isMain && !problem ? live.routes.filter((r) => r.id === pageId && !r.unbuilt).length : 0;
  const hint =
    isMain && problem
      ? { text: problem.message, warn: true }
      : isMain
        ? {
            text: `${list || params.length > 1 ? 'A page if at least one item matches' : 'A page per item'} · ${plural(built, 'page')} built`,
            warn: false,
          }
        : mainId
          ? { text: 'Off: the page’s main widget is another one', warn: false }
          : { text: 'Off: no widget is the main widget, so no pages are built', warn: true };
  const options = [
    ['url', 'From URL'],
    list ? ['all', 'A source'] : ['item', 'Item'],
    ['none', list ? 'None' : 'Manual'],
  ].map(([m, text]) => {
    const noParams = m === 'url' && !params.length;
    const noSources = m === 'item' && !sourceIds.length;
    return [
      m,
      text,
      {
        off: noParams || noSources,
        title: noParams ? NO_PARAMS : noSources ? NO_SOURCES : undefined,
      },
    ];
  });
  return widgetSourceFormSchema({
    file,
    base,
    mode,
    options,
    main: isMain,
    showMain: params.length > 0,
    hint,
    helpContent: list
      ? 'Source: where the List gets its items, one copy of the template each. From URL: the items that match the page’s URL (only on a [param] page). A source: every item of a list in Sources. None: no items. Order: the source’s; drag its items in Sources to change it.'
      : 'Source: where this widget can take values from instead of you typing them, e.g. a name from a list in Sources, shown where its text has {name}. Manual: only what you type (most widgets). Item: one entry you pick from a list in Sources. From URL: the entry the page’s URL names (only on a [param] page, such as /team/[person]/).',
  });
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

function sourceBase(f) {
  const ptr = String(f.ptr || '');
  return ptr.endsWith('/source') ? ptr.slice(0, -7) : ptr;
}

function itemsOf(live, id) {
  const items = live.get(sourceFile(id), '/items');
  return Array.isArray(items) ? items : [];
}

function nameOf(live, id, it) {
  return itemName(it, schemaFor(live.store, sourceFile(id)));
}

export function pickWidgetSourceMode(live, f, m, sourceIds = []) {
  const file = f.file;
  const base = sourceBase(f);
  const pageId = pageIdOf(file, live.files) || '';
  const params = hasParam(pageId) ? paramsOf(pageId) : [];
  const raw = live.get(file, `${base}/source`);
  const source = sourceOf({ source: raw }) ? raw : null;
  const mode = source?.mode ?? 'none';
  if (m === mode) return;
  const from = widgetFromOf(live.content, file, { source });
  const firstFrom = () =>
    from || sourceIds.find((id) => itemsOf(live, id).length) || sourceIds[0] || '';
  const set = (next) =>
    live.store.set(file, `${base}/source`, next ?? undefined, { source: 'panel', structure: true });
  const widget = live.get(file, base) || {};
  const route = live.routeOf(itemEdit().path) || { params: {} };
  const shown = widgetItems(live.ctx, route, widget, widgetType(widget.type));
  const apply = (picked = firstFrom()) => {
    if (m === 'none') return toNone(live, file, base, shown);
    if (m === 'all') return set({ mode: 'all', from: picked });
    if (m === 'url')
      return set(urlSource(live.content, pageSourceOf(live.content, pageId), params));
    const it = shown?.item ?? itemsOf(live, picked).find((i) => typeof i?.id === 'string');
    if (it) set({ mode: 'item', from: picked, id: it.id });
  };
  if (m === 'all' && !firstFrom())
    return openItemDialog({
      mode: 'source',
      value: '',
      none: null,
      sourceIds,
      itemsOf: (id) => itemsOf(live, id),
      nameOf: (id, it) => nameOf(live, id, it),
      onpick: (id) => id && apply(id),
      label: 'Source list',
    });
  apply();
}

function toNone(live, file, base, shown) {
  const source = live.get(file, `${base}/source`);
  const from = widgetFromOf(live.content, file, { source });
  const schema = from ? live.schema(sourceFile(from)) : null;
  const sources = live.content?.sources || {};
  const keys = new Set((schema?.properties || []).map((x) => x.key));
  const scope = { item: shown?.item, keys, sources };
  const own = (v, key) => {
    if (isSegments(v)) {
      const parts = v.map((p) =>
        isPropertySegment(p) && !Array.isArray(sources[p.property])
          ? { ...(p.marks ? { marks: p.marks } : {}), t: segmentText(p, scope) }
          : p,
      );
      if (key === 'text') return parts.filter((p) => !('t' in p) || p.t);
      return parts.some(isPropertySegment) ? parts : parts.map((p) => p.t).join('');
    }
    if (Array.isArray(v)) return v.map((x) => own(x));
    if (v && typeof v === 'object')
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, own(x, k)]));
    return v;
  };
  const widget = live.get(file, base) || {};
  live.store.batch(
    () => {
      live.store.set(file, `${base}/source`, undefined, { source: 'panel', structure: true });
      for (const [k, v] of Object.entries(widget))
        if (k !== 'source' && JSON.stringify(v).includes('"property"'))
          live.store.set(file, `${base}/${k}`, own(structuredClone(v)), {
            source: 'panel',
            structure: true,
          });
    },
    { source: 'panel' },
  );
}

export function setWidgetMain(live, f, on) {
  const file = f.file;
  const at = f.widgetPtr;
  const widget = live.get(file, at) || {};
  const pageId = pageIdOf(file, live.files) || '';
  const params = hasParam(pageId) ? paramsOf(pageId) : [];
  const raw = live.get(file, `${at}/source`);
  const source = sourceOf({ source: raw }) ? raw : null;
  const mode = source?.mode ?? 'none';
  live.store.batch(
    () => {
      if (on && mode !== 'url')
        live.store.set(
          file,
          `${at}/source`,
          urlSource(live.content, pageSourceOf(live.content, pageId), params),
          { source: 'panel', structure: true },
        );
      live.store.set(file, '/main', on ? widget.id : undefined, {
        source: 'panel',
        structure: true,
      });
    },
    { source: 'panel' },
  );
}
