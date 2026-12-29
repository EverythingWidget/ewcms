import { widgetBase } from '../../lib/widget-at.js';
import { PRESETS } from '../../../widgets/list/presets.js';
import { widgetFromOf } from '../../../render/layout/source.js';
import { pageFileOf, pageIdOf, pidOfFile, templateIdOf } from '../../../render/content/files.js';
import { sampleSource } from '../../../widgets/list/template-preview.js';
import { itemEdit } from '../../lib/item-section.js';

export function widgetTemplateId(live, f) {
  const base = widgetBase(f);
  return live.get(f.file, `${base}/config/template`) || PRESETS[0].id;
}

export function widgetTemplateSource(live, f) {
  const base = widgetBase(f);
  const widget = live.get(f.file, base) || {};
  if (templateIdOf(f.file))
    return widget.source?.from || sampleSource(live.content, live.current(f.file)) || '';
  const pageFile = pidOfFile(f.file)
    ? f.file
    : pageFileOf(live.routeOf?.(itemEdit().path)?.pid || '');
  const file = pageIdOf(pageFile, live.content) ? pageFile : f.file;
  return widgetFromOf(live.content, file, widget) || widget.source?.from || '';
}

export function setWidgetTemplate(live, f, id) {
  const base = widgetBase(f);
  live.store.set(f.file, `${base}/config/template`, id, {
    key: `config:${f.file}${base}/config/template`,
    source: 'panel',
    structure: true,
  });
}

export const templateWithFile = (file) => (templateIdOf(file) ? 'template' : 'page');
