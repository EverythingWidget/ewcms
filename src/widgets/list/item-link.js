import { isItemSubPage } from '../../render/content/files.js';
import { tableOf } from '../../render/content/route-table.js';
import { pageTitle, titleCase } from '../../render/content/routes.js';
import { pageSourceOf } from '../../render/layout/source.js';
import { schemaOf } from '../../render/content/schemas.js';
import { isSegments } from '../../render/layout/segments.js';
import { isObject } from '../../render/is.js';
import { itemWidgets } from './item-grid.js';
import { presetOf, presetWidgets, templateOf } from './presets.js';

const hasItemPages = (ctx, source) =>
  (ctx.routes || []).some((r) => r.source === source && r.template);

export const hasLinkProperty = (ctx, source) =>
  !!source &&
  !hasItemPages(ctx, source) &&
  (schemaOf(ctx, source)?.properties || []).some((p) => p.key === 'link' && p.type === 'link');

export function itemLinkOf(ctx, source, item) {
  if (hasLinkProperty(ctx, source)) return isObject(item) ? item.link : undefined;
  return item?.id ? { item: { source, id: item.id } } : undefined;
}

export function templateShowsLink(ctx, id, source) {
  const bound = (w) => w?.type === 'button' && (w.itemLink === true || isSegments(w.config?.link));
  const siteTpl = templateOf(ctx, id);
  if (siteTpl) return siteTpl.clickable !== false || itemWidgets(siteTpl).some(bound);
  const preset = presetOf(id);
  return preset.link || presetWidgets(preset.id, ctx, source).some(bound);
}

export const ITEM_LINK = '__item-link';

function listsIn(content) {
  const out = [];
  const walk = (v) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (isObject(v)) {
      if (v.type === 'list') out.push(v);
      Object.values(v).forEach(walk);
    }
  };
  walk(content?.pages);
  walk(content?.footer);
  walk(content?.templates);
  return out;
}

export function noLinkShownNote(content, source, item) {
  const link = itemLinkOf(content, source, item);
  if (link === undefined || link === null || link === '' || link?.href === '') return '';
  const hidden = listsIn(content).some(
    (l) => l.source?.from === source && !templateShowsLink(content, l.config?.template, source),
  );
  return hidden
    ? 'This template shows no link. Turn on Whole item clickable, or point its Button at the item’s link.'
    : '';
}

export function itemSubPages(content, source) {
  if (!source) return [];
  return tableOf(content)
    .pages.filter((r) => isItemSubPage(r.key) && pageSourceOf(content, r.key) === source)
    .map((r) => {
      const page = content?.pages?.[r.key] || {};
      const title = page.meta?.title || pageTitle(page) || titleCase(r.key.split('/').at(-1));
      return { pid: r.pid, key: r.key, title };
    });
}
