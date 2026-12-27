import { contentFromFiles, isFromRef, sourceFile } from '../../render/content/files.js';
import { getRoutes } from '../../render/content/routes.js';
import { isObject } from '../../render/is.js';
import { newId } from '../../render/layout/ids.js';
import { widgetType } from '../../widgets/index.js';

const here = { path: '/', editFrom: '' };

export function setItemEdit({ path, editFrom } = {}) {
  if (path !== undefined) here.path = path || '/';
  if (editFrom !== undefined) here.editFrom = editFrom || '';
}

export const itemEdit = () => here;

const routeOf = (store, path = here.path) =>
  getRoutes(contentFromFiles(store.current), { unbuilt: true }).find((r) => r.path === path) || null;

export function itemSectionOf(store, file, at, path = here.path) {
  const ref = store.current[file]?.sections?.[at];
  if (!isFromRef(ref)) return null;
  const route = routeOf(store, path);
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

export function fromHost(store, file, at, path = here.path) {
  const host = itemSectionOf(store, file, at, path);
  if (!host || !here.editFrom || host.key !== here.editFrom) return null;
  return host;
}

export function shownSection(store, file, at, path = here.path) {
  const s = store.current[file]?.sections?.[at];
  const host = itemSectionOf(store, file, at, path);
  if (!host) return s;
  const own = host.section;
  return isObject(own)
    ? { ...own, id: s.id, from: s.from, ...(s.enabled === false ? { enabled: false } : {}) }
    : { id: s.id, from: s.from, widgets: [], ...(s.enabled === false ? { enabled: false } : {}) };
}

export function shownSections(store, file, path = here.path) {
  const list = store.current[file]?.sections;
  if (!Array.isArray(list)) return [];
  return list.map((_, at) => shownSection(store, file, at, path));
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

export function fromLabel(store, file, section, path = here.path) {
  const key = section?.from?.property;
  if (!key) return '';
  const route = routeOf(store, path);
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
