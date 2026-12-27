import {
  ANIMATIONS,
  FOOTER,
  HEADER,
  LANG_HEADER,
  LANG_ROUTES,
  LANG_SITE,
  ROUTES,
  SITE,
  THEME,
  CUSTOM_CSS,
  contentFromFiles,
  pidOfFile,
  schemaIdOf,
  sourceIdOf,
  templateIdOf,
} from '../../render/content/files.js';
import { getRoutes } from '../../render/content/routes.js';
import { isObject } from '../../render/is.js';
import { HEADER_ROW_KEYS } from '../../render/shell/header-rows.js';
import { HEADER_AREA_KEYS } from '../../render/shell/header-menu.js';
import { headerSubmenuStyleOf } from '../../render/theme/header-look.js';

const HEADER_LIVE_KEYS = [
  ...HEADER_ROW_KEYS,
  ...HEADER_AREA_KEYS,
  'roleColorsName',
  'border',
  'borderColor',
  'shadow',
  'position',
  'overlay',
];

export const IN_PLACE = [FOOTER, ANIMATIONS, THEME, CUSTOM_CSS];

export const routesFile = (file) =>
  file === ROUTES ||
  file === LANG_ROUTES ||
  !!(sourceIdOf(file) || schemaIdOf(file) || pidOfFile(file));

export const siteFile = (file) => file === SITE || file === LANG_SITE;
export const headerFile = (file) => file === HEADER || file === LANG_HEADER;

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
  const withoutName = (site) =>
    isObject(site)
      ? Object.fromEntries(Object.entries(site).filter(([k]) => k !== 'name'))
      : (site ?? null);
  const shared = JSON.stringify(withoutName(files?.[SITE]));
  return files?.[LANG_SITE] === undefined
    ? shared
    : `${shared}|${JSON.stringify(withoutName(files[LANG_SITE]))}`;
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
  // the language's labels as there or not: a label shows or goes (the CTA), its text is patched
  const own = files?.[LANG_HEADER];
  const shown = (x) => typeof x === 'string' && x !== '';
  const texts = isObject(own)
    ? {
        labels: Object.keys(isObject(own.labels) ? own.labels : {})
          .filter((k) => shown(own.labels[k]))
          .sort(),
        cta: shown(own.cta?.label),
      }
    : null;
  const submenu = headerSubmenuStyleOf(files?.[THEME]?.header?.submenuStyle);
  const extra = (texts ? `|${JSON.stringify(texts)}` : '') + (submenu === 'dropdown' ? '' : `|${submenu}`);
  if (!isObject(header)) return JSON.stringify(header ?? null) + extra;
  const rest = Object.fromEntries(
    Object.entries(header).filter(([k]) => !HEADER_LIVE_KEYS.includes(k)),
  );
  return JSON.stringify(withoutLabels(rest)) + extra;
}

export function needsReload(files, { routes = false, site = true, header = true } = {}) {
  return files.some((f) => {
    if (templateIdOf(f) || IN_PLACE.includes(f)) return false;
    if (routesFile(f)) return routes;
    if (siteFile(f)) return site;
    if (headerFile(f)) return header;
    return true;
  });
}
