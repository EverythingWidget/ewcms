import { HEADER } from '../../../render/content/files.js';
import { fromHost } from '../../lib/item-section.js';

export const omit = (value, unset) => (unset !== undefined && value === unset ? undefined : value);

export function widgetOf(live, loc) {
  const host = fromHost(live.store, loc.file, loc.at);
  if (host) return host.section?.widgets?.[loc.j] || {};
  return live.get(loc.file, `/sections/${loc.at}/widgets/${loc.j}`) || {};
}

export function sectionIndex(live, f) {
  const parts = String(f.ptr || '').split('/');
  const i = parts.indexOf('sections');
  if (i >= 0) {
    const key = parts[i + 1];
    if (/^\d+$/.test(key)) return Number(key);
    const sections = live.get(f.file, '/sections') || [];
    const at = sections.findIndex((s) => s?.id === key);
    if (at >= 0) return at;
  }
  return -1;
}

export const menuList = (live) => {
  const list = live.get(HEADER, '/menu');
  return Array.isArray(list) ? list : [];
};

export const menuAt = (list, path) =>
  path.length === 1 ? list[path[0]] : list[path[0]]?.children?.[path[1]];

export const changeMenu = (live, fn) => {
  const list = structuredClone(menuList(live));
  fn(list);
  live.store.set(HEADER, '/menu', list, { source: 'panel' });
};

export function widgetPtr(f) {
  const ptr = String(f.ptr || '');
  const cut = ptr.lastIndexOf('/config/');
  if (cut >= 0) return ptr.slice(0, cut);
  const sub = ptr.lastIndexOf('/sub');
  if (sub >= 0) return ptr.slice(0, sub);
  return ptr;
}

export function showOnlyPtr(f) {
  return String(f.ptr || '').replace(/\/(property|value)$/, '');
}
