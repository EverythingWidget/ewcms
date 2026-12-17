/**
 * Search and share meta of a page: what <head> says about it (shell/layout.js), what the
 * editor's SEO previews show, and the build's [seo] warnings.
 *
 * Site defaults live in content/site.json:
 *   title          home's title (in full)
 *   titleTemplate  every other page's title: "{page}" is the page's own title, "{site}" the
 *                  site name ("{page} | {site}", the default)
 *   description    the description of pages without their own
 *   socialImage    the social image of pages without their own
 *   url            the site's address: canonical links, og:url, sitemap.xml
 *   robots         "index" (default) or "noindex": keeps the whole site out of search engines
 *   lang           <html lang> (also the editor's page)
 *   entityType     the home page's JSON-LD @type ("Person", the default; "Organization", ...)
 *   name           the site's name: og:site_name, JSON-LD, the editor's title
 * A page's own, in its file's "meta" (src/render/routes.js reads them into its route):
 *   title, description, socialImage (an image: media/ path or R2 key), noindex, canonical
 * [param] pages: see routes.js (the item's name, summary and cover, then the template's meta).
 */
import { altOf, atPlace, isExternal, mediaUrl, imageOf } from './helpers.js';
import { SITE, contentPath } from './files.js';

/** Search engines show about this much of a title / description. */
export const TITLE_MAX = 60;
export const DESCRIPTION_MAX = 160;

/** The site's address without a trailing slash. */
export const siteBase = (site) => String(site?.url || '').replace(/\/+$/, '');

/** A path or URL made absolute on the site ("/about/" -> "https://eeliyarasta.com/about/"). */
export const absolute = (site, url) => (isExternal(url) ? url : siteBase(site) + url);

/**
 * A page's title: the site's titleTemplate around the page's own title (route.js). What the
 * template adds is added once: a title already ending (or starting) with it keeps it as typed
 * ("Uitstraling | Unic Derma" stays).
 */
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

/**
 * A social image: { url (absolute), width, height, alt } of image `src` (media/ path, R2 key or
 * URL), the size of the file the URL points at (from the image's sizes); null without one.
 */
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

/**
 * hreflang for a translated, indexable page: one { hreflang, href } per alternate (self and
 * each translation, absolute), then x-default at the default language's own URL. Nothing for
 * an untranslated page (no alternates) or a noindex page. The canonical URL stays the page's
 * own (`url` in seoOf): a translation is not canonical for another.
 */
function alternateLinks(site, route) {
  const list = Array.isArray(route.alternates) ? route.alternates : [];
  if (route.noindex || list.length < 2) return [];
  const links = list.map((a) => ({ hreflang: a.lang, href: absolute(site, a.path) }));
  const fallback = list.find((a) => a.xDefault);
  if (fallback) links.push({ hreflang: 'x-default', href: absolute(site, fallback.path) });
  return links;
}

/** Everything <head> says about `route`: { title, description, url, image, noindex, alternates }. */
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
    noindex: !!route.noindex,
    alternates: alternateLinks(site, route),
  };
}

/** Pages search engines index that need a look: no description, title or description too long. */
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
