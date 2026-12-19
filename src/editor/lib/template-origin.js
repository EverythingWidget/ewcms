import { FOOTER, HEADER, pidOfFile, templateIdOf } from '../../render/content/files.js';
import { widgetType } from '../../widgets/index.js';

export const MAX_ORIGINS = 2;

export const pushOrigin = (stack, origin) =>
  origin ? [...(stack || []), origin].slice(-MAX_ORIGINS) : [...(stack || [])];

export const popOrigin = (stack) => {
  const list = stack || [];
  return { origin: list.at(-1) ?? null, stack: list.slice(0, -1) };
};

export const originCrumbs = (stack, nameOf = () => '') =>
  (stack || []).map((o, at) => ({
    label:
      (o?.target?.kind === 'item-template' && nameOf(o.target.id)) ||
      o?.title ||
      o?.target?.title ||
      '',
    at,
  }));

export const backLabelOf = (stack, nameOf) => {
  const top = originCrumbs(stack, nameOf).at(-1);
  return top ? `Back to ${top.label}` : 'Back to templates';
};

function countLists(value, id) {
  if (Array.isArray(value)) return value.reduce((n, v) => n + countLists(v, id), 0);
  if (!value || typeof value !== 'object') return 0;
  let n = widgetType(value.type)?.templateOf?.(value) === id ? 1 : 0;
  for (const v of Object.values(value)) n += countLists(v, id);
  return n;
}

export function listUses(files, id) {
  if (!id) return 0;
  let n = 0;
  for (const [file, data] of Object.entries(files || {}))
    if (pidOfFile(file) || file === HEADER || file === FOOTER || templateIdOf(file))
      n += countLists(data?.sections, id);
  return n;
}

export const usesLabel = (n) => `Used in ${n} list${n === 1 ? '' : 's'}`;
