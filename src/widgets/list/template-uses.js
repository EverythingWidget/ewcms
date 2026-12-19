import { isTemplateId } from '../../render/content/files.js';
import { isObject } from '../../render/is.js';

function collect(value, out) {
  if (Array.isArray(value)) for (const v of value) collect(v, out);
  else if (isObject(value))
    for (const [k, v] of Object.entries(value)) {
      if (k === 'template' && isTemplateId(v)) out.templates.add(v);
      else if (k === 'source' && isObject(v) && typeof v.from === 'string' && v.from)
        out.sources.add(v.from);
      collect(v, out);
    }
}

export function usesOf(value, templates = {}) {
  const out = { templates: new Set(), sources: new Set() };
  collect(value, out);
  const queue = [...out.templates];
  while (queue.length) {
    const own = { templates: new Set(), sources: new Set() };
    collect(templates[queue.pop()]?.sections, own);
    for (const s of own.sources) out.sources.add(s);
    for (const t of own.templates) if (!out.templates.has(t)) (out.templates.add(t), queue.push(t));
  }
  return out;
}

export function sectionsUsing(doc, { templates = [], sources = [] } = {}, all = {}) {
  const t = new Set(templates);
  const s = new Set(sources);
  if (!t.size && !s.size) return [];
  return (Array.isArray(doc?.sections) ? doc.sections : [])
    .filter((sec) => {
      const uses = usesOf(sec?.widgets, all);
      return (
        [...uses.templates].some((id) => t.has(id)) || [...uses.sources].some((id) => s.has(id))
      );
    })
    .map((sec) => sec.id)
    .filter((id) => typeof id === 'string');
}
