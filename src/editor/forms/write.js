import { HEADER, LANG_HEADER, THEME, siteFileOf } from '../../render/content/files.js';
import { newId } from '../../render/layout/ids.js';
import { menuIds } from '../lib/pages.js';
import { TYPE_WEIGHTS } from '../../render/layout/type.js';
import { DEFAULT_BANNER_TEXT, BANNER_LOOK } from '../../render/consent.js';
import { MAX_HEADER_ROWS } from '../../render/shell/header-rows.js';
import { previewWithColumns } from '../../widgets/list/template-preview.js';
import { fillOf } from '../../render/layout/place.js';
import {
  COLS,
  heightOf,
  phoneHeightOf,
  ratioOf,
  rowsOf,
  sizeOf,
} from '../../render/layout/index.js';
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
import { BACKDROP_DEFAULTS } from '../../render/backdrop.js';
import { DEFAULT_TIMING } from '../../render/layout/motion.js';
import { setCurtainMode } from '../svelte/animations/entrance-curtain.js';
import { keepFor } from '../svelte/animations/motion.js';
import { innerSourceFor } from '../lib/item-template.js';
import { ITEM_LINK } from '../../widgets/list/item-link.js';
import { fromHost, pageOfItemWidget, shownSection } from '../lib/item-section.js';
import { sourceIdOf } from '../../render/content/files.js';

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
  if (f.write === 'site-setting') return writeSiteSetting(live, f, value);
  if (f.write === 'menu-label') return writeMenuLabel(live, f, value, ctx);
  if (f.write === 'menu-link') return writeMenuLink(live, f, value, ctx);
  if (f.write === 'menu-items') return writeMenuItems(live, f, value, ctx);
  if (f.write === 'theme-typography') return writeThemeTypography(live, f, value);
  if (f.write === 'backdrop') return writeBackdrop(live, f, value);
  if (f.write === 'backdrop-image') return writeBackdropImage(live, f, value);
  if (f.write === 'motion') return writeMotion(live, f, value);
  if (f.write === 'motion-default') return writeMotionDefault(live, f, value);
  if (f.write === 'page-curtain-mode') return writePageCurtainMode(live, f, value);
  if (f.write === 'page-curtain-text') return writePageCurtainText(live, f, value);
  if (f.write === 'template-missing') return writeTemplateMissing(live, f, value);
  if (f.write === 'template-sub') return writeTemplateSub(live, f, value);
  if (f.write === 'template-value') return writeTemplateValue(live, f, value);
  if (f.write === 'template-item-link') return writeTemplateItemLink(live, f, value);
  if (f.write === 'template-inner-source') return writeTemplateInnerSource(live, f, value, ctx);
  if (f.write === 'template-match') return writeTemplateMatch(live, f, value);
  if (f.write === 'list-show-only-property') return writeListShowOnlyProperty(live, f, value);
  if (f.write === 'list-show-only-value') return writeListShowOnlyValue(live, f, value);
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
  const page = ctx.file || f.file;
  const at = ctx.at;
  const j = ctx.j;
  if (Number.isInteger(at) && Number.isInteger(j)) return { file: page, at, j };
  const parts = String(f.ptr || '').split('/');
  if (sourceIdOf(f.file) && parts[0] === 'items' && parts[3] === 'widgets') {
    const widget = parts[4];
    return pageOfItemWidget(live.store, ctx.file || page, widget);
  }
  const file = f.file || ctx.file;
  const si = parts.indexOf('sections');
  const wi = parts.indexOf('widgets');
  if (si < 0 || wi < 0) return null;
  const sections = live.get(file, '/sections') || [];
  const section = parts[si + 1];
  const widget = parts[wi + 1];
  const atN = /^\d+$/.test(section)
    ? Number(section)
    : sections.findIndex((s) => s?.id === section);
  const widgets = shownSection(live.store, file, atN)?.widgets || sections[atN]?.widgets || [];
  const jN = /^\d+$/.test(widget) ? Number(widget) : widgets.findIndex((w) => w?.id === widget);
  return atN >= 0 && jN >= 0 ? { file, at: atN, j: jN } : null;
}

function widgetOf(live, loc) {
  const host = fromHost(live.store, loc.file, loc.at);
  if (host) return host.section?.widgets?.[loc.j] || {};
  return live.get(loc.file, `/sections/${loc.at}/widgets/${loc.j}`) || {};
}

function writeAspect(live, f, value, ctx) {
  const loc = widgetAt(live, f, ctx);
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
  const widget = widgetOf(live, loc);
  const { phone, ...layout } = widget.layout || {};
  setWidget(live.store, loc.file, loc.at, loc.j, {
    showOn: value === 'all' ? undefined : value,
    ...(phone === null && { layout }),
  });
}

function writeBox(live, f, value, ctx) {
  const loc = widgetAt(live, f, ctx);
  if (!loc) return;
  const widget = widgetOf(live, loc);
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
  const s = shownSection(live.store, ctx.file || f.file, at);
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
  const codeLocation = ctx.codeLocation;
  if (!codeLocation) return;
  const html = f.pointer === '/html' ? value : (ctx.html ?? '');
  const needs = f.pointer === '/needsConsent' ? !!value : !!ctx.needsConsent;
  live.store.set(f.file, `/customCode/${codeLocation}`, ctx.codeLocationStored(html, needs), {
    key: `text:${f.file}#/customCode/${codeLocation}`,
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
    const next =
      motion && typeof motion === 'object' ? { ...motion, animation: value } : { animation: value };
    live.store.set(f.file, ptr, next, { source: 'motion-structure' });
  }
}

function writeAnimAnimation(live, f, value, ctx) {
  ctx.setAnimation?.(value);
}

function writeCurtain(live, f, value, ctx) {
  if (f.pointer === '/ease') return ctx.edit?.setSharedEase?.(value);
  if (f.type === 'ease') return ctx.edit?.setStepEase?.(f.pointer, value);
  ctx.edit?.setField?.(String(f.pointer || '').replace(/^\//, ''), value);
}

function writeBackdrop(live, f, value) {
  const key = String(f.pointer || f.ptr || '')
    .split('/')
    .pop();
  let next = value;
  if (key === 'shade') next = Math.round(Number(value)) / 100;
  if (next === BACKDROP_DEFAULTS[key]) live.store.remove(f.file, f.ptr, { source: 'panel' });
  else live.store.set(f.file, f.ptr, next, { source: 'panel', key: `backdrop:${f.file}${f.ptr}` });
}

function writeBackdropImage(live, f, value) {
  if (value) return live.store.set(f.file, f.ptr, value, { source: 'panel' });
  const parts = String(f.ptr || '').split('/');
  const i = Number(parts.at(-1));
  const list = [...(live.get(f.file, '/backdrop/images') || [])];
  if (!Number.isInteger(i) || i < 0) return;
  list.splice(i, 1);
  live.store.set(f.file, '/backdrop/images', list, { source: 'panel' });
}

function writeMotion(live, f, value) {
  live.store.set(f.file, f.ptr, value, {
    key: `anim:${f.ptr}`,
    keep: f.keep ?? keepFor('animation'),
    source: 'motion',
  });
}

function writeMotionDefault(live, f, value) {
  const key = String(f.pointer || '')
    .split('/')
    .pop();
  let next = value;
  if (next === '' || next === undefined || next === null) next = undefined;
  else if (DEFAULT_TIMING[key] === 'seconds') {
    next = Number(next);
    if (!Number.isFinite(next) || next < 0) return;
  } else next = String(next);
  live.store.set(f.file, f.ptr, next, {
    key: `text:${f.file}#${f.ptr}`,
    source: 'panel',
  });
}

function writePageCurtainMode(live, f, value) {
  setCurtainMode(live.store, { file: f.file, ptr: f.ptr }, value);
}

function writePageCurtainText(live, f, value) {
  const next = f.omitEmpty && value === '' ? undefined : value;
  live.store.set(f.file, f.ptr, next, {
    source: 'panel',
    key: `curtain-text:${f.edit}`,
  });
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

function writeSiteSetting(live, f, value) {
  const key = String(f.pointer || f.ptr || '').replace(/^\//, '');
  const file = f.file || siteFileOf(key);
  let next = value;
  if (key === 'mediaUrl') next = String(value ?? '').trim();
  else if (key === 'forms/endpoint' || key === 'forms/turnstileSiteKey')
    next = String(value ?? '').trim() || undefined;
  else if (key === 'cookieBannerText') {
    const t = typeof value === 'string' ? value.trim() : '';
    next = !t || t === DEFAULT_BANNER_TEXT ? undefined : value;
  } else if (BANNER_LOOK[key]) next = value === BANNER_LOOK[key][0] ? undefined : value;
  else if (key === 'lang') next = value;
  live.store.set(file, f.ptr || `/${key}`, next, {
    key: `text:${file}#${f.ptr || `/${key}`}`,
    source: 'panel',
  });
}

const menuList = (live) => {
  const list = live.get(HEADER, '/menu');
  return Array.isArray(list) ? list : [];
};
const menuAt = (list, path) =>
  path.length === 1 ? list[path[0]] : list[path[0]]?.children?.[path[1]];
const changeMenu = (live, fn) => {
  const list = structuredClone(menuList(live));
  fn(list);
  live.store.set(HEADER, '/menu', list, { source: 'panel' });
};

function writeMenuLabel(live, f, value, ctx) {
  const path = ctx.path || [];
  let entry = menuAt(menuList(live), path);
  if (!entry) return;
  const taken = () => menuIds({ menu: menuList(live) });
  if (!entry.id) {
    const id = newId('mn', taken());
    changeMenu(live, (list) => {
      menuAt(list, path).id = id;
    });
    entry = { ...entry, id };
  }
  const all = f.pointer === '/all';
  const ptr = `/labels/${entry.id}${all ? '.all' : ''}`;
  live.store.set(LANG_HEADER, ptr, value || undefined, {
    key: `text:${LANG_HEADER}#${ptr}`,
    source: 'panel',
    keep: 1,
  });
}

function writeMenuLink(live, f, value, ctx) {
  const path = ctx.path || [];
  changeMenu(live, (list) => {
    const item = menuAt(list, path);
    if (!item) return;
    delete item.page;
    delete item.item;
    delete item.href;
    if (value) Object.assign(item, value);
    else delete item.newTab;
  });
}

function writeMenuItems(live, f, value, ctx) {
  const path = ctx.path || [];
  changeMenu(live, (list) => {
    const item = menuAt(list, path);
    if (!item) return;
    if (value) item.items = value;
    else delete item.items;
  });
}

function writeThemeTypography(live, f, value) {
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

function writeTemplateMissing(live, f, value) {
  live.store.set(f.file, f.ptr, value || undefined, { source: 'panel', structure: true });
}

function writeTemplateSub(live, f, value) {
  live.store.set(f.file, f.ptr, value || undefined, { source: 'panel', structure: true });
}

function writeTemplateValue(live, f, value) {
  const next = typeof f.writeValue === 'function' ? f.writeValue(value) : value;
  live.store.set(f.file, f.ptr, next, { source: 'panel', structure: !!f.structure });
}

function widgetPtr(f) {
  const ptr = String(f.ptr || '');
  const cut = ptr.lastIndexOf('/config/');
  if (cut >= 0) return ptr.slice(0, cut);
  const sub = ptr.lastIndexOf('/sub');
  if (sub >= 0) return ptr.slice(0, sub);
  return ptr;
}

function writeTemplateItemLink(live, f, value) {
  const base = widgetPtr(f);
  const itemLink = Array.isArray(value) && value.length === 1 && value[0]?.property === ITEM_LINK;
  live.store.batch(
    () => {
      live.store.set(f.file, `${base}/itemLink`, itemLink ? true : undefined, {
        source: 'panel',
        structure: true,
      });
      if (!itemLink) live.store.set(f.file, `${base}/sub`, undefined, { source: 'panel', structure: true });
      live.store.set(
        f.file,
        f.ptr,
        itemLink ? undefined : typeof f.writeValue === 'function' ? f.writeValue(value) : value,
        { source: 'panel', structure: true },
      );
    },
    { source: 'panel' },
  );
}

function writeTemplateInnerSource(live, f, value, ctx) {
  const base = String(f.ptr || '').replace(/\/source\/mode$/, '');
  const prev = live.get(f.file, `${base}/source`) || {};
  live.store.set(
    f.file,
    `${base}/source`,
    innerSourceFor(value, prev, {
      listProperty: ctx.listProperty || 'images',
      source: ctx.innerFrom || '',
      own: 'id',
    }),
    { source: 'panel', structure: true },
  );
}

function writeTemplateMatch(live, f, value) {
  const base = String(f.ptr || '').replace(/\/source\/where\/rules\/0\/(property|parent)$/, '');
  const where = structuredClone(live.get(f.file, `${base}/source/where`) || { op: 'and', rules: [{}] });
  where.rules[0] = { ...where.rules[0], [f.matchKey]: value };
  live.store.set(f.file, `${base}/source/where`, where, { source: 'panel', structure: true });
}

function showOnlyPtr(f) {
  return String(f.ptr || '').replace(/\/(property|value)$/, '');
}

function writeListShowOnlyProperty(live, f, value) {
  live.store.set(f.file, showOnlyPtr(f), value ? { property: value } : undefined, {
    key: `config:${f.file}${showOnlyPtr(f)}`,
    source: 'panel',
    structure: true,
  });
}

function writeListShowOnlyValue(live, f, value) {
  const ptr = showOnlyPtr(f);
  const property = live.get(f.file, `${ptr}/property`);
  if (!property) return;
  live.store.set(
    f.file,
    ptr,
    { property, value: String(value) },
    { key: `config:${f.file}${ptr}`, source: 'panel', structure: true },
  );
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
