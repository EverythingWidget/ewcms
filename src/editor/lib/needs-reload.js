/**
 * When the preview has to load its page again instead of updating in place (src/editor/main.js).
 * Everything updates in place by default: a page's or the footer's sections are swapped in
 * (layout-sync.js), an item template's Lists and a source's sections rendered again where they
 * show (widgets/list/template-uses.js), animations updated live. Only what changes routes
 * or navigation, which every page around the sections shows, needs a reload:
 *
 *   a source, its schema or a page     only when the site's routes changed (routesKey): an item
 *                                      or a page added or removed, moved, a slug, or the name or
 *                                      cover of an item the menu lists
 *   the site's settings                when they changed (siteKey)
 *   the menu (header.json: not its rows, headerKey), the images' and the UI strings
 *   any other file the rule doesn't know (a reload is always right)
 *
 * Never: item templates, the footer, animations, redirects (none of them is a route), and
 * theme.json (CSS variables, role colors and the color-scheme meta: ../theme-vars.js puts them on the preview as typed).
 */
import {
  ANIMATIONS,
  FOOTER,
  HEADER,
  IMAGES,
  REDIRECTS,
  SITE,
  STRINGS,
  THEME,
  contentFromFiles,
  pageIdOf,
  schemaIdOf,
  sourceIdOf,
  templateIdOf,
} from '../../render/files.js';
import { getRoutes } from '../../render/routes.js';
import { isObject } from '../../render/is.js';
import { HEADER_ROW_KEYS } from '../../render/header-rows.js';
import { MENU_KEY } from '../../render/header-menu.js';

/** header.json's keys the editor puts on the preview as typed (its rows, where its menu sits). */
export const HEADER_LIVE_KEYS = [...HEADER_ROW_KEYS, MENU_KEY];

/** Files that never reload the preview: rendered in place, or never shown. */
export const IN_PLACE = [FOOTER, ANIMATIONS, REDIRECTS, THEME];
/** Files that always do: the menu and what every page shows around its sections. */
export const RELOADS = [HEADER, SITE, IMAGES, STRINGS];

/** A file whose edits change the routes only sometimes (routesKey tells). */
export const routesFile = (file) => !!(sourceIdOf(file) || schemaIdOf(file) || pageIdOf(file));

/** The sources the menu lists ("items": a source id, at any depth of header.json). */
function navSources(nav, out = new Set()) {
  if (Array.isArray(nav)) for (const v of nav) navSources(v, out);
  else if (isObject(nav))
    for (const [k, v] of Object.entries(nav)) {
      if (k === 'items' && typeof v === 'string') out.add(v);
      else navSources(v, out);
    }
  return out;
}

/**
 * The site's routes as one string: their paths and 302s, and the name and cover of the items of
 * the sources the menu lists (its dropdowns show them). Equal before and after an edit: no route
 * or menu entry changed.
 */
export function routesKey(files) {
  const content = contentFromFiles(files);
  const listed = navSources(content.header);
  return JSON.stringify(
    getRoutes(content, { unbuilt: true }).map((r) => [
      r.path,
      r.redirect || '',
      r.source && listed.has(r.source) ? [r.name, r.image || ''] : '',
    ]),
  );
}

/**
 * site.json as one string, without its name: ../shell-sync.js writes the name into the preview as
 * typed. Equal before and after, nothing else in it changed. (The look the preview takes live
 * is theme.json's, never site.json's.)
 */
export function siteKey(files) {
  const site = files?.[SITE];
  if (!isObject(site)) return JSON.stringify(site ?? null);
  const rest = Object.fromEntries(Object.entries(site).filter(([k]) => k !== 'name'));
  return JSON.stringify(rest);
}

/**
 * The menu's labels as the preview shows them, not their text (a [data-edit] the bridge writes as
 * typed): whether each has one. A label that comes or goes changes the markup (the CTA, an
 * item's "all" link): the preview loads again for that.
 */
function withoutLabels(v) {
  if (Array.isArray(v)) return v.map(withoutLabels);
  if (!isObject(v)) return v;
  return Object.fromEntries(
    Object.entries(v).map(([k, x]) => [
      k,
      (k === 'label' || k === 'all') && typeof x === 'string' ? x !== '' : withoutLabels(x),
    ]),
  );
}

/**
 * header.json as one string, without its rows (the header's height), its menu's area (where
 * the menu sits) and its labels' text (the nav items', their "all" links', the CTA's): the
 * preview takes those as typed (../theme-vars.js; the labels are [data-edit] texts). Equal
 * before and after, only those changed (or nothing).
 */
export function headerKey(files) {
  const header = files?.[HEADER];
  if (!isObject(header)) return JSON.stringify(header ?? null);
  const rest = Object.fromEntries(
    Object.entries(header).filter(([k]) => !HEADER_LIVE_KEYS.includes(k)),
  );
  return JSON.stringify(withoutLabels(rest));
}

/**
 * True when an edit of `files` needs the preview loaded again. `routes`: whether the site's
 * routes changed with it (routesKey before and after; asked only when routesFile(file) is one);
 * `site`: whether site.json changed (siteKey; left out: it did); `header`: whether header.json
 * changed beyond its rows (headerKey; left out: it did).
 */
export function needsReload(files, { routes = false, site = true, header = true } = {}) {
  return files.some((f) => {
    if (templateIdOf(f) || IN_PLACE.includes(f)) return false;
    if (routesFile(f)) return routes;
    if (f === SITE) return site;
    if (f === HEADER) return header;
    return true; // RELOADS, and anything else
  });
}
