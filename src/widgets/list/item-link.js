/**
 * A List item's link (#50): where the item leads, and whether its template shows that link.
 */
import { schemaOf } from '../../render/schemas.js';
import { isElements } from '../../render/layout/elements.js';
import { isObject } from '../../render/is.js';
import { itemWidgets } from './item-grid.js';
import { presetOf, presetWidgets, templateOf } from './presets.js';

const hasItemPages = (ctx, source) =>
  (ctx.routes || []).some((r) => r.source === source && r.template);

/** Does the source have a "link" property of type link, and no [param] page of its own? */
export const hasLinkProperty = (ctx, source) =>
  !!source &&
  !hasItemPages(ctx, source) &&
  (schemaOf(ctx, source)?.properties || []).some((p) => p.key === 'link' && p.type === 'link');

/**
 * The item's link as a link object: a source with no [param] page and a "link" property, the
 * item's own link; else the item's page ({ item }).
 */
export function itemLinkOf(ctx, source, item) {
  if (hasLinkProperty(ctx, source)) return isObject(item) ? item.link : undefined;
  return item?.id ? { item: { source, id: item.id } } : undefined;
}

/** Does a List's template show its items' link? The item itself is a link (clickable, the
 * preset's link), or one of its Buttons uses the item's link (itemLink) or is bound to a link. */
export function templateShowsLink(ctx, id, source) {
  const bound = (w) => w?.type === 'button' && (w.itemLink === true || isElements(w.config?.link));
  const siteTpl = templateOf(ctx, id);
  if (siteTpl) return siteTpl.clickable !== false || itemWidgets(siteTpl).some(bound);
  const preset = presetOf(id);
  return preset.link || presetWidgets(preset.id, ctx, source).some(bound);
}

/**
 * The Button's link picker in a template (#50): its "Item's link" choice. Not a property name a
 * source can have, so it never collides with one; picked, it sets the Button's itemLink.
 */
export const ITEM_LINK = '__item-link';

/** Every List widget in the site's pages, footer and templates. */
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

/**
 * The note next to an item's link field (#50): when the item has a link but a List of its source
 * uses a template that shows no link, say so. '' when there is nothing to say.
 */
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
