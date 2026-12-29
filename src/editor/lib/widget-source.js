import { hasParam, pageIdOf, paramsOf, sourceFile } from '../../render/content/files.js';
import {
  pageSourceOf,
  sourceOf,
  urlSource,
  widgetFromOf,
  widgetItems,
} from '../../render/layout/source.js';
import { isPropertySegment, isSegments, segmentText } from '../../render/layout/segments.js';
import { openItemDialog } from '../svelte/dialogs/dialogs.svelte.js';
import { schemaFor, itemName } from '../svelte/sources/source-items.js';
import { itemEdit } from './item-section.js';
import { widgetType } from '../../widgets/index.js';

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
