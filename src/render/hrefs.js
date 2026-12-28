import { idWant, isId } from './layout/ids.js';
import { isSlug } from './content/files.js';
import { NEW_TAB, extAttrs, itemHref, warnOnce, warnProblem } from './helpers.js';
import { fileHref, isSafeFileName } from './files.js';
import { isObject } from './is.js';

const KINDS = ['page', 'item', 'href', 'file'];

export function isSafeHref(href) {
  if (typeof href !== 'string') return false;
  // eslint-disable-next-line no-control-regex -- the control characters browsers skip
  const s = href.replace(/[\u0000-\u0020\u007f-\u009f]/g, '');
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(s);
  return !scheme || ['http', 'https', 'mailto', 'tel'].includes(scheme[1].toLowerCase());
}
const isRelativeHref = (href) => {
  const s = typeof href === 'string' ? href.trim() : '';
  return s !== '' && !/^[a-z][a-z0-9+.-]*:/i.test(s) && !/^[/#?]/.test(s);
};
const RELATIVE_HREF =
  'a link path starts with / (/people/) or is an #anchor: a path without one is tried from the page it is on';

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

export const linkKind = (v) =>
  isObject(v) ? (KINDS.filter((k) => v[k] !== undefined)[0] ?? null) : null;

export function linkProblem(v, extra = []) {
  if (!isObject(v)) return 'a link: { "page" }, { "item" }, { "href" } or { "file" }';
  const kinds = KINDS.filter((k) => v[k] !== undefined);
  if (kinds.length !== 1)
    return 'one of "page" (a page id), "item" ({ source, id }), "href" or "file" (a file name)';
  const allowed = [...KINDS, 'newTab', ...extra, ...(kinds[0] === 'item' ? ['sub'] : [])];
  const others = Object.keys(v).filter((k) => !allowed.includes(k));
  if (others[0] === 'sub') return '"sub" is only for an "item" link';
  if (others.length) return `a link has no "${others[0]}"`;
  if (v.newTab !== undefined && typeof v.newTab !== 'boolean')
    return '"newTab" must be true (always a new tab) or false (never); left out, only an external link opens in one';
  if (kinds[0] === 'page' && !isId(v.page, 'pag')) return `"page" must be ${idWant('pag', v.page)}`;
  if (kinds[0] === 'item' && !(isObject(v.item) && isSlug(v.item.source) && isSlug(v.item.id)))
    return '"item" must be { "source": "<source>", "id": "<item id>" }';
  if (v.sub !== undefined && !isId(v.sub, 'pag')) return `"sub" must be ${idWant('pag', v.sub)}`;
  if (kinds[0] === 'href' && typeof v.href !== 'string') return '"href" must be a text';
  if (kinds[0] === 'href' && !isSafeHref(v.href)) return UNSAFE_HREF;
  if (kinds[0] === 'href' && isRelativeHref(v.href)) return RELATIVE_HREF;
  if (kinds[0] === 'file' && typeof v.file !== 'string') return '"file" must be a text';
  if (kinds[0] === 'file' && !isSafeFileName(v.file))
    return '"file" must be a file name inside files/, with no folders, .. or odd characters';
  return null;
}

export const newTabAttrs = (link, href) =>
  `${link?.newTab === true ? NEW_TAB : link?.newTab === false ? '' : extAttrs(href)}${
    linkKind(link) === 'file' ? ' download' : ''
  }`;

export const asLink = (v) => (v === undefined || v === null || v === '' ? undefined : v);

const pageRoute = (ctx, id) => ctx.routes?.find((r) => r.pid === id && !r.template) || null;

export function hrefOf(ctx, link, where = 'a link') {
  const safe = (href) => {
    if (isDraftHref(href))
      warnOnce(`${where} points at the editor's preview: set its link again`, 'links');
    if (isSafeHref(href)) return href;
    warnOnce(`${where} has an unsafe URL: "#"`, 'links');
    return '#';
  };
  if (typeof link === 'string') return safe(link);
  switch (linkKind(link)) {
    case 'href':
      return safe(String(link.href));
    case 'page': {
      const r = pageRoute(ctx, link.page);
      if (r?.enabled === false) {
        warnProblem(
          `${where} points at page "${link.page}", which is disabled: enable it in its page settings, or remove the link ("#" until then)`,
          'links',
        );
        return '#';
      }
      if (r) return r.redirect || r.path;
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
      if (item) return itemHref(ctx, source, item, link.sub, where);
      const fallback = !link.sub && ctx.defaultPaths?.items?.[source]?.[id];
      if (fallback) return fallback;
      warnProblem(
        `${where} points at item "${id}" of "${source}", which isn't there: use an item id of that source, or remove the link ("#" until then)`,
        'links',
      );
      return '#';
    }
    case 'file':
      return fileHref(ctx, link.file, where);
    default:
      return '';
  }
}
