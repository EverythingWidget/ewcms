import { contentFromFiles, isFromRef, sourceFile } from '../../render/content/files.js';
import { getRoutes } from '../../render/content/routes.js';
import { isObject } from '../../render/is.js';
import { newId } from '../../render/layout/ids.js';
import { widgetType } from '../../widgets/index.js';
import { ui } from '../svelte/state/ui.svelte.js';

let path = '/';

export function setItemEdit({ path: next } = {}) {
  if (next !== undefined) path = next || '/';
}

export const itemEdit = () => ({ path, editFrom: ui.editFrom || '' });

export function mergeFromSection(ref, own) {
  const hidden = ref?.enabled === false ? { enabled: false } : {};
  return isObject(own)
    ? { ...own, id: ref.id, from: ref.from, ...hidden }
    : { id: ref.id, from: ref.from, widgets: [], ...hidden };
}

const routeOf = (store, at = path) =>
  getRoutes(contentFromFiles(store.current), { unbuilt: true }).find((r) => r.path === at) || null;

function itemSectionOf(store, file, at, here = path) {
  const ref = store.current[file]?.sections?.[at];
  if (!isFromRef(ref)) return null;
  const route = routeOf(store, here);
  const source = route?.source;
  const item = route?.album;
  const key = ref.from?.property;
  if (!source || !item?.id || typeof key !== 'string' || !key) return null;
  const list = store.current[sourceFile(source)]?.items;
  const index = Array.isArray(list) ? list.findIndex((it) => it?.id === item.id) : -1;
  if (index < 0) return null;
  const own = list[index]?.[key];
  return {
    file: sourceFile(source),
    ptr: `/items/${index}/${key}`,
    parts: ['items', index, key],
    index,
    key,
    section: isObject(own) ? own : null,
    ref,
  };
}

export function fromHost(store, file, at, here = path) {
  const host = itemSectionOf(store, file, at, here);
  if (!host || !ui.editFrom || host.key !== ui.editFrom) return null;
  return host;
}

export function shownSection(store, file, at, here = path) {
  const s = store.current[file]?.sections?.[at];
  const host = itemSectionOf(store, file, at, here);
  if (!host) return s;
  return mergeFromSection(s, host.section);
}

export function shownSections(store, file, here = path) {
  const list = store.current[file]?.sections;
  if (!Array.isArray(list)) return [];
  return list.map((_, at) => shownSection(store, file, at, here));
}

export function itemPageOf(routes, source, itemId) {
  return (routes || []).find((r) => r.source === source && r.album?.id === itemId && r.path) || null;
}

export function blankItemSection(taken = new Set()) {
  return { id: newId('sec', taken), widgets: [] };
}

export function sectionSummary(section) {
  const widgets = Array.isArray(section?.widgets) ? section.widgets : [];
  const n = widgets.length;
  const flow = section?.flow === 'stacked' ? 'Stacked' : 'Free';
  const names = widgets.map((w) => widgetType(w?.type)?.label || w?.type || '').filter(Boolean);
  return {
    count: `${n} ${n === 1 ? 'widget' : 'widgets'} · ${flow}`,
    names: names.join(', '),
  };
}

export function fromLabel(store, file, section, here = path) {
  const key = section?.from?.property;
  if (!key) return '';
  const route = routeOf(store, here);
  const source = route?.source;
  if (!source) return key;
  const schema = store.current[`sources/${source}.schema.json`];
  const prop = (schema?.properties || []).find((f) => f.key === key);
  return prop?.label || key;
}

export function pageOfItemWidget(store, pageFile, widgetId) {
  const list = store.current[pageFile]?.sections;
  if (!Array.isArray(list) || !widgetId) return null;
  for (const at of list.keys()) {
    const shown = shownSection(store, pageFile, at);
    const j = (shown?.widgets || []).findIndex((w) => w?.id === widgetId);
    if (j >= 0) return { file: pageFile, at, j };
  }
  return null;
}
