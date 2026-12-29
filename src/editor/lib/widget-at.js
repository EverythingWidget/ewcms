import { sourceIdOf } from '../../render/content/files.js';
import { pageOfItemWidget, shownSection } from './item-section.js';

export function widgetAt(live, f) {
  const parts = String(f?.ptr || '').split('/');
  if (sourceIdOf(f?.file) && parts[0] === 'items' && parts[3] === 'widgets')
    return pageOfItemWidget(live.store, f.file, parts[4]);
  const file = f?.file;
  const si = parts.indexOf('sections');
  const wi = parts.indexOf('widgets');
  if (si < 0 || wi < 0) return null;
  const sections = live.get(file, '/sections') || [];
  const section = parts[si + 1];
  const widget = parts[wi + 1];
  const at = /^\d+$/.test(section) ? Number(section) : sections.findIndex((s) => s?.id === section);
  const widgets = shownSection(live.store, file, at)?.widgets || sections[at]?.widgets || [];
  const j = /^\d+$/.test(widget) ? Number(widget) : widgets.findIndex((w) => w?.id === widget);
  return at >= 0 && j >= 0 ? { file, at, j, id: widgets[j]?.id || widget } : null;
}

export function widgetOf(live, f) {
  const loc = widgetAt(live, f);
  if (!loc) return live.get(f.file, widgetBase(f)) || {};
  const host = shownSection(live.store, loc.file, loc.at);
  return host?.widgets?.[loc.j] || {};
}

export function widgetBase(f) {
  const ptr = String(f?.ptr || '');
  const i = ptr.lastIndexOf('/widgets/');
  if (i < 0) return ptr.replace(/\/source$/, '');
  const rest = ptr.slice(i + 9);
  return ptr.slice(0, i + 9) + rest.split('/')[0];
}
