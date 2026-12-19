import { isTemplate, paramsOf, parentId, pathOfId } from '../render/content/files.js';
import { widgetsOf } from '../render/layout/ids.js';
import { pageSourceOf, sourceOf } from '../render/layout/source.js';

export function sourcePage(ctx, source) {
  const ids = Object.keys(ctx.pages || {}).sort();
  const page = (id) => ctx.pages[id];
  const tpl = ids.find(
    (id) => paramsOf(id).length === 1 && isTemplate(id) && pageSourceOf(ctx, id) === source,
  );
  if (tpl) return pathOfId(parentId(tpl));
  const lists = ids.find(
    (id) =>
      id !== 'home' &&
      !paramsOf(id).length &&
      widgetsOf(page(id)).some((widget) => {
        const s = sourceOf(widget);
        return s?.mode === 'all' && s.from === source;
      }),
  );
  return lists ? pathOfId(lists) : `/${source}/`;
}
