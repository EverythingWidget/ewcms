import {
  ANIMATIONS,
  FOOTER,
  HEADER,
  IMAGES,
  ROUTES,
  SITE,
  STRINGS,
  THEME,
  contentFromFiles,
  pidOfFile,
  schemaIdOf,
  sourceIdOf,
  templateIdOf,
} from '../../render/files.js';
import { getRoutes } from '../../render/routes.js';
import { isObject } from '../../render/is.js';
import { HEADER_ROW_KEYS } from '../../render/header-rows.js';
import { MENU_KEY } from '../../render/header-menu.js';

export const HEADER_LIVE_KEYS = [...HEADER_ROW_KEYS, MENU_KEY, 'roleColorsName'];

export const IN_PLACE = [FOOTER, ANIMATIONS, THEME];
export const RELOADS = [HEADER, SITE, IMAGES, STRINGS];

export const routesFile = (file) =>
  file === ROUTES || !!(sourceIdOf(file) || schemaIdOf(file) || pidOfFile(file));

function navSources(nav, out = new Set()) {
  if (Array.isArray(nav)) for (const v of nav) navSources(v, out);
  else if (isObject(nav))
    for (const [k, v] of Object.entries(nav)) {
      if (k === 'items' && typeof v === 'string') out.add(v);
      else navSources(v, out);
    }
  return out;
}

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

export function siteKey(files) {
  const site = files?.[SITE];
  if (!isObject(site)) return JSON.stringify(site ?? null);
  const rest = Object.fromEntries(Object.entries(site).filter(([k]) => k !== 'name'));
  return JSON.stringify(rest);
}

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

export function headerKey(files) {
  const header = files?.[HEADER];
  if (!isObject(header)) return JSON.stringify(header ?? null);
  const rest = Object.fromEntries(
    Object.entries(header).filter(([k]) => !HEADER_LIVE_KEYS.includes(k)),
  );
  return JSON.stringify(withoutLabels(rest));
}

export function needsReload(files, { routes = false, site = true, header = true } = {}) {
  return files.some((f) => {
    if (templateIdOf(f) || IN_PLACE.includes(f)) return false;
    if (routesFile(f)) return routes;
    if (f === SITE) return site;
    if (f === HEADER) return header;
    return true;
  });
}
