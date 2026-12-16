import { LANG_SITE, SITE, SITE_TEXT_KEYS, pathOfId } from '../../src/render/files.js';
import { ROUTE_SOURCE } from '../../scripts/test-layout.mjs';

/**
 * Content files with pages at their addresses: routed({ home: page, 'people/[person]': page,
 * 'site.json': … }) gives the files (names ending in .json) plus routes.json and
 * pages/<page id>.json for the pages (keyed by page id; one without an id gets one). site.json's
 * text keys (name, title, ...) go in the language's site.json ("lang/site.json"), as on disk.
 */
export function routed(entries, rest = {}, redirects = []) {
  const files = { ...rest };
  const routes = {};
  Object.entries(entries).forEach(([key, page], i) => {
    if (key.endsWith('.json')) return void (files[key] = page);
    const data = page.id ? page : { ...page, id: `pag-t${String(i).padStart(3, '0')}` };
    const source = page[ROUTE_SOURCE];
    routes[pathOfId(key)] = key.includes('[') && source ? { page: data.id, source } : data.id;
    files[`pages/${data.id}.json`] = data;
  });
  files['routes.json'] = { version: 1, routes, redirects };
  const site = files[SITE];
  if (site && SITE_TEXT_KEYS.some((k) => k in site)) {
    const texts = Object.fromEntries(SITE_TEXT_KEYS.filter((k) => k in site).map((k) => [k, site[k]]));
    files[SITE] = Object.fromEntries(Object.entries(site).filter(([k]) => !(k in texts)));
    files[LANG_SITE] = { ...files[LANG_SITE], ...texts };
  }
  return files;
}
