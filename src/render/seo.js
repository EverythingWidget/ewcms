import { altOf, atPlace, isExternal, mediaUrl, imageOf } from './helpers.js';
import { SITE, contentPath } from './content/files.js';

export const TITLE_MAX = 60;
export const DESCRIPTION_MAX = 160;

export const siteBase = (site) => String(site?.url || '').replace(/\/+$/, '');

export const absolute = (site, url) => (isExternal(url) ? url : siteBase(site) + url);

export function fillTitle(site, page) {
  const tpl = String(site?.titleTemplate || '{page} | {site}').replaceAll(
    '{site}',
    site?.name ?? '',
  );
  const at = tpl.indexOf('{page}');
  if (at < 0) return tpl;
  const [before, after] = [tpl.slice(0, at), tpl.slice(at + '{page}'.length)];
  let own = String(page ?? '');
  if (after.trim() && own.endsWith(after)) own = own.slice(0, -after.length);
  if (before.trim() && own.startsWith(before)) own = own.slice(before.length);
  return tpl.replaceAll('{page}', own);
}

export function socialImage(ctx, src) {
  if (!src) return null;
  const url = absolute(ctx.site, mediaUrl(ctx, src));
  const image = imageOf(ctx, src);
  const size = image?.srcset?.find((s) => absolute(ctx.site, s.url) === url);
  const width = size?.w || image?.width;
  return {
    url,
    width,
    height: width && image?.width ? Math.round((width * image.height) / image.width) : undefined,
    alt: altOf(ctx, src),
  };
}

function alternateLinks(site, route) {
  const list = Array.isArray(route.alternates) ? route.alternates : [];
  if (route.noindex || site?.previewBuild || list.length < 2) return [];
  const links = list.map((a) => ({ hreflang: a.lang, href: absolute(site, a.path) }));
  const fallback = list.find((a) => a.xDefault);
  if (fallback) links.push({ hreflang: 'x-default', href: absolute(site, fallback.path) });
  return links;
}

export function seoOf(ctx, route) {
  const { site } = ctx;
  const path = route.out === '404.html' ? '/404' : route.path;
  return {
    title: route.title,
    description: route.description || '',
    url: absolute(site, route.canonical || path),
    image: atPlace(
      route.image
        ? `${contentPath(route.file || 'routes.json')}: "meta.socialImage"`
        : `${contentPath(SITE)}: "socialImage"`,
      () => socialImage(ctx, route.image || site.socialImage),
    ),
    noindex: !!route.noindex || site?.previewBuild === true,
    canonical: site?.previewBuild !== true,
    alternates: alternateLinks(site, route),
  };
}

export function seoWarnings(routes) {
  return routes
    .filter((r) => !r.noindex)
    .flatMap((r) => [
      ...(r.description ? [] : [`${r.path}: no description (and no site default)`]),
      ...(r.title.length > TITLE_MAX
        ? [`${r.path}: title is ${r.title.length} characters (search shows ~${TITLE_MAX})`]
        : []),
      ...((r.description || '').length > DESCRIPTION_MAX
        ? [
            `${r.path}: description is ${r.description.length} characters (search shows ~${DESCRIPTION_MAX})`,
          ]
        : []),
    ]);
}
