import { HEADER, THEME } from '../../render/content/files.js';
import { MAX_HEADER_ROWS } from '../../render/shell/header-rows.js';
import { previewWithColumns } from '../../widgets/list/template-preview.js';
import { fillOf } from '../../render/layout/place.js';
import { COLS, heightOf, phoneHeightOf, ratioOf, rowsOf, sizeOf } from '../../render/layout/index.js';
import { CONTAINED_MIN, isMaxWidth } from '../../render/layout/contain.js';
import { clampSpaceRows } from '../../render/layout/space.js';
import { BUTTON_SURFACES, NAV_ACTIVE_STYLES } from '../../render/layout/contain.js';
import { STYLE_KEYS } from '../../widgets/list/item-style.js';
import {
  placeAt,
  setPhoneHeight,
  setSection,
  setSectionBackground,
  setSectionDivider,
  setSectionRows,
  setWidget,
} from '../overlay/layout-ops.js';
import { sizePatch } from '../lib/widget-layout.js';
import { DIVIDER_SHAPES } from '../../render/layout/divider.js';

const omit = (value, unset) => (unset !== undefined && value === unset ? undefined : value);

export function writeFormField(live, f, value, ctx = {}) {
  const file = f.file;
  const ptr = f.ptr;
  const type = f.type;
  if (type === 'aspect') return writeAspect(live, f, value, ctx);
  if (type === 'grid-position') return writeGrid(live, f, value, ctx);
  if (ptr?.endsWith('/showOn') || f.pointer === '/showOn') return writeShowOn(live, f, value, ctx);
  if (ptr?.endsWith('/box') || f.pointer === '/box') return writeBox(live, f, value, ctx);
  if (ptr?.endsWith('/place') && type === 'placement') return writePlace(live, f, value, ctx);
  if (f.write === 'section') return writeSectionField(live, f, value, ctx);
  if (f.write === 'section-height') return writeSectionHeight(live, f, value, ctx);
  if (f.write === 'section-rows') return writeSectionRows(live, f, value, ctx);
  if (f.write === 'background') return writeBackground(live, f, value, ctx);
  if (f.write === 'divider') return writeDivider(live, f, value, ctx);
  if (f.write === 'header-look') return writeHeaderLook(live, f, value, ctx);
  if (f.write === 'header-rows') return writeHeaderRows(live, f, value);
  if (f.write === 'phone-toggle') return writePhoneToggle(live, f, value);
  if (f.write === 'page-enabled') return writePageEnabled(live, f, value);
  if (f.write === 'template-columns') return writeTemplateColumns(live, f, value);
  if (f.write === 'widget-role') return writeWidgetRole(live, f, value);
  if (f.write === 'cta-link') return writeCtaLink(live, f, value);
  if (f.write === 'theme-layout') return writeThemeLayout(live, f, value);
  if (f.write === 'redirect-from') return writeRedirectFrom(live, f, value);
  if (f.write === 'redirect-to') return writeRedirectTo(live, f, value);
  if (f.write === 'redirect-status') return writeRedirectStatus(live, f, value);
  if (f.write === 'custom-code') return writeCustomCode(live, f, value, ctx);
  if (f.write === 'widget-source-mode') return writeWidgetSourceMode(live, f, value, ctx);
  if (f.write === 'widget-main') return writeWidgetMain(live, f, value, ctx);
  if (f.write === 'list-template') return writeListTemplate(live, f, value);
  if (f.write === 'widget-animation') return writeWidgetAnimation(live, f, value);
  if (f.write === 'anim-animation') return writeAnimAnimation(live, f, value, ctx);
  if (f.write === 'curtain') return writeCurtain(live, f, value, ctx);
  if (f.write === 'page-own') return writePageOwn(live, f, value);
  if (f.write === 'template-join') return writeTemplateJoin(live, f, value);
  const next = f.omitEmpty && (value === '' || value === false) ? undefined : omit(value, f.unset);
  live.store.set(file, ptr, next, {
    source: 'panel',
    structure: [
      'boolean',
      'select',
      'seg',
      'spot',
      'image',
      'placement',
      'role-colors',
      'link',
    ].includes(type),
    ...(typeof next !== 'object' && !['boolean', 'select', 'seg', 'spot', 'image'].includes(type)
      ? { key: `text:${f.edit}` }
      : {}),
  });
}

function widgetAt(live, f, ctx) {
  const file = f.file || ctx.file;
  const at = ctx.at;
  const j = ctx.j;
  if (Number.isInteger(at) && Number.isInteger(j)) return { file, at, j };
  const parts = String(f.ptr || '').split('/');
  const si = parts.indexOf('sections');
  const wi = parts.indexOf('widgets');
  if (si < 0 || wi < 0) return null;
  const sections = live.get(file, '/sections') || [];
  const section = parts[si + 1];
  const widget = parts[wi + 1];
  const atN = /^\d+$/.test(section)
    ? Number(section)
    : sections.findIndex((s) => s?.id === section);
  const widgets = sections[atN]?.widgets || [];
  const jN = /^\d+$/.test(widget) ? Number(widget) : widgets.findIndex((w) => w?.id === widget);
  return atN >= 0 && jN >= 0 ? { file, at: atN, j: jN } : null;
}

function writeAspect(live, f, value, ctx) {
  const loc = widgetAt(live, f, ctx);
  if (!loc) return;
  const widget = live.get(loc.file, `/sections/${loc.at}/widgets/${loc.j}`) || {};
  const size = sizeOf(widget);
  const ratio = widget.aspect || '4:5';
  if (value && typeof value === 'object') {
    if (value.size !== undefined) value = value.size;
    else if (value.aspect && ratioOf(value.aspect))
      return setWidget(live.store, loc.file, loc.at, loc.j, { aspect: String(value.aspect).trim() });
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

function writeGrid(live, f, value, ctx) {
  const loc = widgetAt(live, f, ctx);
  if (!loc || !value || typeof value !== 'object') return;
  placeAt(live.store, loc.file, loc.at, loc.j, value, {
    phone: !!ctx.phone,
    key: `position:${loc.file}#${ctx.id || ''}`,
  });
}

function writeShowOn(live, f, value, ctx) {
  const loc = widgetAt(live, f, ctx);
  if (!loc) return;
  const widget = live.get(loc.file, `/sections/${loc.at}/widgets/${loc.j}`) || {};
  const { phone, ...layout } = widget.layout || {};
  setWidget(live.store, loc.file, loc.at, loc.j, {
    showOn: value === 'all' ? undefined : value,
    ...(phone === null && { layout }),
  });
}

function writeBox(live, f, value, ctx) {
  const loc = widgetAt(live, f, ctx);
  if (!loc) return;
  const widget = live.get(loc.file, `/sections/${loc.at}/widgets/${loc.j}`) || {};
  if (value === (fillOf(widget) ? 'fill' : 'fit')) return;
  setWidget(live.store, loc.file, loc.at, loc.j, { box: value });
}

function writePlace(live, f, value, ctx) {
  const loc = widgetAt(live, f, ctx);
  if (!loc) return;
  setWidget(live.store, loc.file, loc.at, loc.j, { place: value });
}

function sectionIndex(live, f, ctx) {
  if (Number.isInteger(ctx.at)) return ctx.at;
  const parts = String(f.ptr || '').split('/');
  const i = parts.indexOf('sections');
  if (i < 0) return -1;
  const key = parts[i + 1];
  if (/^\d+$/.test(key)) return Number(key);
  const sections = live.get(f.file, '/sections') || [];
  return sections.findIndex((s) => s?.id === key);
}

function writeSectionField(live, f, value, ctx) {
  const at = sectionIndex(live, f, ctx);
  if (at < 0) return;
  const key = String(f.pointer || f.ptr)
    .split('/')
    .pop();
  const next = f.omitEmpty && !String(value ?? '').trim() ? undefined : omit(value, f.unset);
  setSection(live.store, f.file, at, { [key]: next }, f.key);
}

function writeSectionHeight(live, f, value, ctx) {
  const at = sectionIndex(live, f, ctx);
  if (at < 0) return;
  const phone = f.pointer === '/phone/height' || !!ctx.phone;
  const s = live.current(f.file)?.sections?.[at];
  if (!s) return;
  const now = phone ? phoneHeightOf(s) : heightOf(s);
  if (value === now) return;
  if (phone) return setPhoneHeight(live.store, f.file, at, value);
  const esc = globalThis.CSS?.escape ? CSS.escape(s.id) : s.id;
  const el = s.id && ctx.bridge?.doc ? ctx.bridge.doc.querySelector(`[data-sec="${esc}"]`) : null;
  const measured = parseInt(el?.style.getPropertyValue('--frows'), 10) || 0;
  setSection(live.store, f.file, at, {
    height: value,
    rows: value === 'custom' ? { min: s.rows?.min || measured || rowsOf(s) } : undefined,
  });
}

function writeSectionRows(live, f, value, ctx) {
  const at = sectionIndex(live, f, ctx);
  if (at < 0 || typeof value !== 'number' || !Number.isFinite(value)) return;
  const phone = f.pointer === '/phone/rows/min' || !!ctx.phone;
  setSectionRows(live.store, f.file, at, value, {
    phone,
    key: `section:${f.file}#${at}/${phone ? 'phone/' : ''}rows/min`,
  });
}

function writeBackground(live, f, value, ctx) {
  const at = sectionIndex(live, f, ctx);
  if (at < 0) return;
  const key = String(f.pointer || '')
    .split('/')
    .pop();
  const next =
    key === 'image'
      ? value || undefined
      : f.omitEmpty && (value === '' || value === undefined)
        ? undefined
        : omit(value, f.unset);
  setSectionBackground(live.store, f.file, at, { [key]: next }, f.key);
}

function writeDivider(live, f, value, ctx) {
  const at = sectionIndex(live, f, ctx);
  if (at < 0) return;
  const key = String(f.pointer || '')
    .split('/')
    .pop();
  if (key === 'shape' && (value === false || value === undefined || value === ''))
    return setSectionDivider(live.store, f.file, at, { shape: undefined });
  if (key === 'shape' && value === true)
    return setSectionDivider(live.store, f.file, at, { shape: DIVIDER_SHAPES[0] });
  const n = key === 'height' || key === 'repeats' ? Math.round(Number(value)) : value;
  const stored = (key === 'height' || key === 'repeats') && Number.isFinite(n) ? Math.max(1, n) : n;
  setSectionDivider(live.store, f.file, at, { [key]: stored }, f.key);
}

function writeHeaderRows(live, f, value) {
  const key = String(f.pointer || f.ptr)
    .split('/')
    .pop();
  if (value !== undefined && !Number.isFinite(value)) return;
  const n =
    value === undefined ? undefined : Math.min(MAX_HEADER_ROWS, Math.max(1, Math.round(value)));
  live.store.batch(
    () => {
      live.store.set(THEME, `/header/${key}`, n, {
        key: `text:${THEME}#/header/${key}`,
        source: 'panel',
      });
      if (live.get(HEADER, `/${key}`) !== undefined)
        live.store.set(HEADER, `/${key}`, undefined, { source: 'panel' });
    },
    { source: 'panel' },
  );
}

function writePhoneToggle(live, f, value) {
  const key = String(f.pointer || '')
    .split('/')
    .pop();
  const next = { ...(live.get(HEADER, '/phoneToggle') || {}), [key]: value };
  live.store.set(HEADER, '/phoneToggle', next, { source: 'panel' });
}

function writePageEnabled(live, f, value) {
  live.store.set(f.file, '/enabled', value ? undefined : false, { source: 'panel' });
}

function writeTemplateColumns(live, f, value) {
  const tpl = live.current(f.file) || {};
  live.store.set(f.file, '/preview', previewWithColumns(tpl.preview, Number(value)), {
    source: 'panel',
    structure: true,
  });
}

function writeWidgetRole(live, f, value) {
  const role = String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '');
  live.store.set(f.file, f.ptr, role || undefined, { source: 'panel' });
}

function writeCtaLink(live, f, value) {
  const next = { ...(live.get(HEADER, '/cta') || {}) };
  delete next.page;
  delete next.item;
  delete next.href;
  if (value) Object.assign(next, value);
  live.store.set(HEADER, '/cta', next, { source: 'panel' });
}

function writeThemeLayout(live, f, value) {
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

function writeRedirectFrom(live, f, value) {
  live.store.set(f.file, f.ptr, String(value ?? '').trim(), {
    key: `text:${f.edit}`,
    source: 'panel',
  });
}

function writeRedirectTo(live, f, value) {
  const next = value === '(external)' ? 'https://' : value;
  live.store.set(f.file, f.ptr, next, { key: `text:${f.edit}`, source: 'panel' });
}

function writeRedirectStatus(live, f, value) {
  live.store.set(f.file, f.ptr, value === 301 ? undefined : value, {
    key: `text:${f.edit}`,
    source: 'panel',
  });
}

function writeCustomCode(live, f, value, ctx) {
  const slot = ctx.slot;
  if (!slot) return;
  const html = f.pointer === '/html' ? value : (ctx.html ?? '');
  const needs = f.pointer === '/needsConsent' ? !!value : !!ctx.needsConsent;
  live.store.set(f.file, `/customCode/${slot}`, ctx.slotStored(html, needs), {
    key: `text:${f.file}#/customCode/${slot}`,
    source: 'panel',
  });
}

function writeWidgetSourceMode(live, f, value, ctx) {
  ctx.pickMode?.(value);
}

function writeWidgetMain(live, f, value, ctx) {
  ctx.setMain?.(!!value);
}

function writeListTemplate(live, f, value, ctx) {
  ctx.onTemplate?.();
  live.store.set(f.file, f.ptr, value, {
    key: `config:${f.file}${f.ptr}`,
    source: 'panel',
    structure: true,
  });
}

function writeWidgetAnimation(live, f, value) {
  const ptr = f.ptr;
  if (!value) live.store.remove(f.file, ptr, { keep: 4, source: 'motion-structure' });
  else {
    const motion = live.get(f.file, ptr);
    const next = motion && typeof motion === 'object' ? { ...motion, animation: value } : { animation: value };
    live.store.set(f.file, ptr, next, { source: 'motion-structure' });
  }
}

function writeAnimAnimation(live, f, value, ctx) {
  ctx.setAnimation?.(value);
}

function writeCurtain(live, f, value, ctx) {
  if (f.pointer === '/ease' || f.type === 'ease') return ctx.edit?.setSharedEase?.(value);
  ctx.edit?.setField?.(String(f.pointer || '').replace(/^\//, ''), value);
}

function writePageOwn(live, f, value) {
  live.store.set(f.file, '/ownPage', value ? undefined : false, {
    key: `text:${f.file}#/ownPage`,
    source: 'panel',
  });
}

function writeTemplateJoin(live, f, value) {
  live.store.set(f.file, f.ptr, value, { source: 'panel' });
}

function writeHeaderLook(live, f, value) {
  const key = String(f.pointer || f.ptr)
    .split('/')
    .pop();
  const next = omit(value, f.unset);
  live.store.batch(
    () => {
      live.store.set(THEME, `/header/${key}`, next, { source: 'panel' });
      if (live.get(HEADER, `/${key}`) !== undefined)
        live.store.set(HEADER, `/${key}`, undefined, { source: 'panel' });
    },
    { source: 'panel' },
  );
}
