import { fillOf } from '../../../render/layout/place.js';
import { COLS, ratioOf, sizeOf } from '../../../render/layout/index.js';
import { CONTAINED_MIN, isMaxWidth } from '../../../render/layout/contain.js';
import { clampSpaceRows } from '../../../render/layout/space.js';
import { BUTTON_SURFACES, NAV_ACTIVE_STYLES } from '../../../render/layout/contain.js';
import { STYLE_KEYS } from '../../../widgets/list/item-style.js';
import { TYPE_WEIGHTS } from '../../../render/layout/type.js';
import { THEME } from '../../../render/content/files.js';
import { placeAt, setWidget } from '../../overlay/layout-ops.js';
import { sizePatch } from '../../lib/widget-layout.js';
import { widgetAt } from '../../lib/widget-at.js';
import { widgetOf } from './shared.js';

export function writeAspect(live, f, value, ctx) {
  const loc = widgetAt(live, f);
  if (!loc) return;
  const widget = widgetOf(live, loc);
  const size = sizeOf(widget);
  const ratio = widget.aspect || '4:5';
  if (value && typeof value === 'object') {
    if (value.size !== undefined) value = value.size;
    else if (value.aspect && ratioOf(value.aspect))
      return setWidget(live.store, loc.file, loc.at, loc.j, {
        aspect: String(value.aspect).trim(),
      });
    else if (value.rows !== undefined)
      return setWidget(live.store, loc.file, loc.at, loc.j, { rows: value.rows });
  }
  if (typeof value === 'string' && ratioOf(value))
    return setWidget(live.store, loc.file, loc.at, loc.j, { aspect: value.trim() });
  if (value === size) return;
  const next = value === 'aspect' ? 'aspect' : value === 'rows' ? 'rows' : 'auto';
  if (next === size) return;
  const rows = ctx.shownRows ?? 1;
  setWidget(live.store, loc.file, loc.at, loc.j, sizePatch(next, { rows, ratio }));
}

export function writeGrid(live, f, value, ctx) {
  const loc = widgetAt(live, f);
  if (!loc || !value || typeof value !== 'object') return;
  placeAt(live.store, loc.file, loc.at, loc.j, value, {
    phone: !!ctx.phone,
    key: `position:${loc.file}#${loc.id || ''}`,
  });
}

export function writeShowOn(live, f, value) {
  const loc = widgetAt(live, f);
  if (!loc) return;
  const widget = widgetOf(live, loc);
  const { phone, ...layout } = widget.layout || {};
  setWidget(live.store, loc.file, loc.at, loc.j, {
    showOn: value === 'all' ? undefined : value,
    ...(phone === null && { layout }),
  });
}

export function writeBox(live, f, value) {
  const loc = widgetAt(live, f);
  if (!loc) return;
  const widget = widgetOf(live, loc);
  if (value === (fillOf(widget) ? 'fill' : 'fit')) return;
  setWidget(live.store, loc.file, loc.at, loc.j, { box: value });
}

export function writePlace(live, f, value) {
  const loc = widgetAt(live, f);
  if (!loc) return;
  setWidget(live.store, loc.file, loc.at, loc.j, { place: value });
}

export function writeThemeLayout(live, f, value) {
  const path = String(f.pointer || '').replace(/^\/layout\/?/, '');
  if (path === 'containedCols') {
    if (!Number.isInteger(value) || value < CONTAINED_MIN || value > COLS) return;
    return live.store.set(THEME, '/layout/containedCols', value, {
      key: `text:${THEME}#/layout/containedCols`,
      source: 'panel',
    });
  }
  if (path === 'maxWidth') {
    const next = value === '' || value === null ? undefined : value;
    if (next !== undefined && !isMaxWidth(next)) return;
    return live.store.set(THEME, '/layout/maxWidth', next, {
      key: `text:${THEME}#/layout/maxWidth`,
      source: 'panel',
    });
  }
  if (path === 'sectionSpace' || path === 'sectionSpacePhone') {
    const n = value === undefined ? undefined : clampSpaceRows(value);
    if (value !== undefined && n === null) return;
    const stored = path === 'sectionSpacePhone' ? n : n || undefined;
    return live.store.set(THEME, `/layout/${path}`, stored, {
      key: `text:${THEME}#/layout/${path}`,
      source: 'panel',
    });
  }
  const stored = live.get(THEME, '/layout');
  const layout = stored && typeof stored === 'object' ? structuredClone(stored) : {};
  const parts = path.split('/').filter(Boolean);
  const group = parts.length === 2 ? parts[0] : '';
  const holder = group ? (layout[group] = { ...(layout[group] || {}) }) : layout;
  const key = parts[parts.length - 1];
  let next = value === '' ? undefined : value;
  if (path === 'radius' || group) {
    if (key === 'surface') {
      if (next !== undefined && !BUTTON_SURFACES.includes(next)) return;
    } else if (key === 'activeStyle') {
      if (next !== undefined && !NAV_ACTIVE_STYLES.includes(next)) return;
    } else if (key === 'imageRatio') {
      if (next !== undefined && !STYLE_KEYS.imageRatio.includes(next)) return;
    } else if (next !== undefined && !(typeof next === 'number' && next >= 0)) return;
  }
  if (next === undefined) delete holder[key];
  else holder[key] = next;
  for (const g of ['buttons', 'nav', 'list'])
    if (layout[g] && typeof layout[g] === 'object' && !Object.keys(layout[g]).length)
      delete layout[g];
  live.store.set(THEME, '/layout', Object.keys(layout).length ? layout : undefined, {
    key: `text:${THEME}#/layout/${path}`,
    source: 'panel',
  });
}

export function writeThemeTypography(live, f, value) {
  const parts = String(f.pointer || '')
    .replace(/^\/typography\/?/, '')
    .split('/')
    .filter(Boolean);
  if (parts[0] === 'fonts') {
    const role = parts[1];
    const v = typeof value === 'string' ? value.trim() : '';
    live.store.set(THEME, `/typography/fonts/${role}`, v || undefined, {
      key: `text:${THEME}#/typography/fonts/${role}`,
      source: 'panel',
    });
    return;
  }
  const [group, key] = parts;
  if (key === 'font' || key === 'case') {
    const v = typeof value === 'string' ? value.trim() : '';
    value = v || undefined;
  } else if (key === 'weight') {
    if (value !== undefined && !TYPE_WEIGHTS.includes(value)) return;
  } else if (key === 'letterSpacing') {
    if (value !== undefined && !(typeof value === 'number' && Number.isFinite(value))) return;
  } else if (value !== undefined && !(typeof value === 'number' && value > 0)) return;
  live.store.set(THEME, `/typography/${group}/${key}`, value, {
    key: `text:${THEME}#/typography/${group}/${key}`,
    source: 'panel',
  });
}
