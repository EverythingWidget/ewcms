/**
 * Links in the content point at what they mean, not at a URL: the URL is made at build time.
 *
 *   { "page": "pag-k3x9" }                              a page, by its id (its file's "id")
 *   { "item": { "source": "people", "id": "itm-k3x9" } } a source item's page, by the item's id
 *   { "href": "https://…" }                            anything else: a full URL, mailto:, #anchor
 *
 * So renaming or moving a page, or changing an item's id, never breaks a link (redirects, the
 * one place paths stay, are for the outside world). A link setting bound to an item's link
 * property ([{ "property" }], layout/segments.js) resolves to that property's link: a source's
 * "link" property stores one of these three (or '' for none).
 * Menu items (header.json) are links too: { label, page | item | href, ... }.
 * A Button's link, a menu item and the CTA may add "newTab" (newTabAttrs).
 */
import { idWant, isId } from './layout/ids.js';
import { isSlug } from './files.js';
import { NEW_TAB, extAttrs, itemHref, warnOnce, warnProblem } from './helpers.js';
import { isObject } from './is.js';

const KINDS = ['page', 'item', 'href'];

/**
 * Is `href` a URL a link may have: http(s):, mailto:, tel:, or one without a scheme (a path,
 * #anchor, ?query). javascript:, data:, vbscript: and the like are not (also hidden behind
 * whitespace, control characters or odd case: browsers ignore those).
 */
export function isSafeHref(href) {
  if (typeof href !== 'string') return false;
  // eslint-disable-next-line no-control-regex -- the control characters browsers skip
  const s = href.replace(/[\u0000-\u0020\u007f-\u009f]/g, '');
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(s);
  return !scheme || ['http', 'https', 'mailto', 'tel'].includes(scheme[1].toLowerCase());
}
/**
 * Is `href` a bare word ("people", "about.html"): no scheme, and not a path (/), #anchor or ?query?
 * It would be tried from the page it is on, so on /people/noor/ it is /people/noor/people.
 */
export const isRelativeHref = (href) => {
  const s = typeof href === 'string' ? href.trim() : '';
  return s !== '' && !/^[a-z][a-z0-9+.-]*:/i.test(s) && !/^[/#?]/.test(s);
};
export const RELATIVE_HREF =
  'a link path starts with / (/people/) or is an #anchor: a path without one is tried from the page it is on';

/**
 * Is `href` the editor's own preview address (http://localhost:5173/contact/?draft=<session>#):
 * what a copied editor link resolves to (its rendered href="#" made absolute by the browser),
 * never a link anyone meant. A paste drops it; a link already saved as one stays editable (the
 * link box opens empty) and the build warns.
 */
export function isDraftHref(href) {
  return (
    typeof href === 'string' &&
    /^https?:\/\/[^/?#]+\/[^?#]*\?(?:[^#]*&)?draft=[0-9a-f-]{8,}/i.test(href.trim())
  );
}
export const DRAFT_HREF =
  "This link held the editor's own preview address, not yours: type its address again";

export const UNSAFE_HREF =
  'a link must be a web address (https://…), mailto:, tel:, a path (/about/) or #anchor';

/** Which kind of link `v` holds ('page' | 'item' | 'href'), or null. */
export const linkKind = (v) =>
  isObject(v) ? (KINDS.filter((k) => v[k] !== undefined)[0] ?? null) : null;

export const NEW_TAB_ONLY = '"newTab" works only on a Button\'s link, a menu item and the CTA';

/**
 * What's wrong with the shape of a link (`v`: the link, or a menu item holding one): null when
 * fine. `extra`: other keys `v` may have (a menu item's label, children, ...); "newTab" only where
 * the link's <a> reads it (newTabAttrs).
 */
export function linkProblem(v, extra = []) {
  if (!isObject(v)) return 'a link: { "page" }, { "item" } or { "href" }';
  const kinds = KINDS.filter((k) => v[k] !== undefined);
  if (kinds.length !== 1) return 'one of "page" (a page id), "item" ({ source, id }) or "href"';
  const others = Object.keys(v).filter((k) => !KINDS.includes(k) && !extra.includes(k));
  if (others[0] === 'newTab') return NEW_TAB_ONLY;
  if (others.length) return `a link has no "${others[0]}"`;
  if (v.newTab !== undefined && typeof v.newTab !== 'boolean')
    return '"newTab" must be true (always a new tab) or false (never); left out, only an external link opens in one';
  if (kinds[0] === 'page' && !isId(v.page, 'pag')) return `"page" must be ${idWant('pag', v.page)}`;
  if (kinds[0] === 'item' && !(isObject(v.item) && isSlug(v.item.source) && isSlug(v.item.id)))
    return '"item" must be { "source": "<source>", "id": "<item id>" }';
  if (kinds[0] === 'href' && typeof v.href !== 'string') return '"href" must be a text';
  if (kinds[0] === 'href' && !isSafeHref(v.href)) return UNSAFE_HREF;
  if (kinds[0] === 'href' && isRelativeHref(v.href)) return RELATIVE_HREF;
  return null;
}

/**
 * The target of a link's <a> (`href`: its URL): a new tab when its "newTab" is true, never when
 * false; left out, only for an external URL.
 */
export const newTabAttrs = (link, href) =>
  link?.newTab === true ? NEW_TAB : link?.newTab === false ? '' : extAttrs(href);

/** A link property's stored value as a link: the link object, undefined for no link ('', null, undefined). */
export const asLink = (v) => (v === undefined || v === null || v === '' ? undefined : v);

/** The page route of a page id (ctx.routes: fixed pages only; [param] pages have no one URL). */
export const pageRoute = (ctx, id) =>
  ctx.routes?.find((r) => r.pid === id && !r.template) || null;

/**
 * The URL of a link: a page's path, an item page's path, or the href as it is. '' for no
 * link; '#' (and a build warning naming `where`) for a page or item that isn't there.
 */
export function hrefOf(ctx, link, where = 'a link') {
  // bound: the item's own link text; never an unsafe URL (javascript:, …)
  const safe = (href) => {
    if (isDraftHref(href))
      warnOnce(`${where} points at the editor's preview: set its link again`, 'links');
    if (isSafeHref(href)) return href;
    warnOnce(`${where} has an unsafe URL: "#"`, 'links');
    return '#';
  };
  // a text: a URL worked out at render ({back}, the page around this one), not a stored link
  if (typeof link === 'string') return safe(link);
  switch (linkKind(link)) {
    case 'href':
      return safe(String(link.href));
    case 'page': {
      const r = pageRoute(ctx, link.page);
      if (r) return r.redirect || r.path; // a folder without its own page: its first sub page
      // another language without that page: its default-language URL
      const fallback = ctx.defaultPaths?.pages?.[link.page];
      if (fallback) return fallback;
      warnProblem(
        `${where} points at page "${link.page}", which is no page: link to a page that exists (its "id" in content/en/pages), or remove the link ("#" until then)`,
        'links',
      );
      return '#';
    }
    case 'item': {
      const { source, id } = link.item || {};
      const list = ctx.sources?.[source];
      const item = Array.isArray(list) ? list.find((it) => it?.id === id) : null;
      if (item) return itemHref(ctx, source, item);
      // another language without that item: its default-language page
      const fallback = ctx.defaultPaths?.items?.[source]?.[id];
      if (fallback) return fallback;
      warnProblem(
        `${where} points at item "${id}" of "${source}", which isn't there: use an item id of that source, or remove the link ("#" until then)`,
        'links',
      );
      return '#';
    }
    default:
      return '';
  }
}
