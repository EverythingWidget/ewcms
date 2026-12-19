import { isObject } from '../../render/is.js';
import { isTemplateId } from '../../render/content/files.js';
import { detailsOf } from './details.js';
import { itemWidgets } from './item-grid.js';

export const INNER_MODES = ['property', 'match', 'all', 'item'];
const NAME = /^[\w-]+$/;
const SLUG = /^[a-z0-9][a-z0-9-]*$/;
export function innerItems(ctx, source, item) {
  const s = isObject(source) ? source : {};
  if (s.mode === 'property') {
    const v = isObject(item) ? item[s.property] : undefined;
    const items = (Array.isArray(v) ? v : []).map((e) =>
      isObject(e)
        ? e
        : typeof e === 'string' && /\.(jpe?g|png|webp|avif|gif)$/i.test(e)
          ? { image: e }
          : { title: String(e ?? '') },
    );
    return { source: '', items };
  }
  const list = Array.isArray(ctx?.sources?.[s.from]) ? ctx.sources[s.from] : [];
  if (s.mode === 'all') return { source: s.from, items: list };
  if (s.mode === 'item')
    return { source: s.from, items: list.filter((it) => it?.id === s.id).slice(0, 1) };
  if (s.mode === 'match') {
    const rules = Array.isArray(s.where?.rules) ? s.where.rules : [];
    const hit = (it, r) => {
      const want = item?.[r.parent];
      return (
        want !== undefined &&
        want !== null &&
        want !== '' &&
        String(it?.[r.property] ?? '') === String(want)
      );
    };
    const any = s.where?.op === 'or';
    return {
      source: s.from,
      items: rules.length
        ? list.filter((it) =>
            any ? rules.some((r) => hit(it, r)) : rules.every((r) => hit(it, r)),
          )
        : [],
    };
  }
  return { source: '', items: [] };
}

export const innerKeys = (source) =>
  source?.mode === 'property' ? new Set(['image', 'title']) : null;

export function innerSourceProblems(src, at) {
  const shape = `${at}.source must be { "mode": "property", "property" }, { "mode": "match", "from", "where": { "op", "rules": [{ "property", "parent" }] } }, { "mode": "all", "from" } or { "mode": "item", "from", "id" }`;
  if (!isObject(src) || !INNER_MODES.includes(src.mode)) return [shape];
  if (src.mode === 'property')
    return typeof src.property === 'string' &&
      NAME.test(src.property) &&
      Object.keys(src).length === 2
      ? []
      : [shape];
  if (typeof src.from !== 'string' || !SLUG.test(src.from)) return [shape];
  if (src.mode === 'all') return Object.keys(src).length === 2 ? [] : [shape];
  if (src.mode === 'item')
    return typeof src.id === 'string' && Object.keys(src).length === 3 ? [] : [shape];
  const w = src.where;
  const ok =
    isObject(w) &&
    ['and', 'or'].includes(w.op) &&
    Array.isArray(w.rules) &&
    w.rules.length > 0 &&
    w.rules.every(
      (r) =>
        isObject(r) &&
        NAME.test(r.property ?? '') &&
        NAME.test(r.parent ?? '') &&
        Object.keys(r).length === 2,
    );
  return ok ? [] : [shape];
}

export const innerTemplates = (tpl) =>
  flatWidgets(tpl)
    .filter((w) => w?.type === 'list' && isTemplateId(w.config?.template))
    .map((w) => w.config.template);

export const holdsList = (tpl) => flatWidgets(tpl).some((w) => w?.type === 'list');

export const flatWidgets = (tpl) => itemWidgets(tpl);

export const holdsCarousel = (tpl) =>
  flatWidgets(tpl).some((w) => w?.type === 'list' && w.config?.arrangement === 'carousel');

const labelOf = (templates, id) => templates?.[id]?.name || id;

export function nestingProblems(templates = {}) {
  const out = [];
  for (const [id, tpl] of Object.entries(templates || {}))
    for (const inner of innerTemplates(tpl)) {
      const seen = new Set();
      const leads = (t) => {
        if (t === id) return true;
        if (seen.has(t)) return false;
        seen.add(t);
        return innerTemplates(templates[t]).some(leads);
      };
      if (leads(inner))
        out.push({
          level: 'error',
          message: `templates/${id}.json: This list can't use ${labelOf(templates, inner)}, because ${labelOf(templates, inner)} already contains it.`,
        });
      else if (detailsOf(templates[inner]))
        out.push({
          level: 'error',
          message: `templates/${id}.json: A list inside a list's template can't use items that open: ${labelOf(templates, inner)} has Summary and details.`,
        });
      else if (holdsList(templates[inner]))
        out.push({
          level: 'error',
          message: `templates/${id}.json: A list inside a list's template can't hold another list (two levels at most): ${labelOf(templates, inner)} holds one.`,
        });
    }
  return out;
}

export function innerChoice(templates, id, inner) {
  if (!isTemplateId(inner)) return '';
  if (
    nestingProblems({
      ...templates,
      [id]: {
        ...templates?.[id],
        sections: [{ id: 'sec-tryy', widgets: [{ type: 'list', config: { template: inner } }] }],
      },
    }).some(
      (p) => p.message.startsWith(`templates/${id}.json:`) && /already contains it/.test(p.message),
    )
  )
    return 'loop';
  if (detailsOf(templates?.[inner])) return 'opens';
  return holdsList(templates?.[inner]) ? 'deep' : '';
}
