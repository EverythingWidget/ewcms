import { schemeOf, themeVars } from '../render/theme/theme.js';
import { roleColorsStyle, pagePaletteAttr, roleColorsClass } from '../render/theme/colors.js';
import { headerRowsCss } from '../render/shell/header-rows.js';
import { logoSizeStyle } from '../render/shell/logo-size.js';
import { HEADER_AREAS, areaOf, areaStyle } from '../render/shell/header-menu.js';
import { applyPalette } from '../client/palette.js';
import { headerBorderColorOf, headerBorderOf, headerOverlayOf, headerPositionOf, headerShadowOf } from '../render/theme/header-look.js';

const ROOT_BLOCK = /\s*:root:root\s*\{[^}]*\}/g;

export function themeStyleText(text, theme, fonts) {
  const vars = themeVars(theme, fonts);
  const rest = String(text || '').replace(ROOT_BLOCK, '').trimEnd();
  return vars ? `${rest}\n      :root:root {\n        ${vars};\n      }\n    ` : rest;
}

export function applyThemeVars(doc, theme, fonts) {
  if (!doc?.head) return;
  let el = doc.getElementById('theme-vars');
  const text = themeStyleText(el?.textContent, theme, fonts);
  if (!el) {
    if (!text.trim()) return;
    el = doc.createElement('style');
    el.id = 'theme-vars';
    doc.head.prepend(el);
  }
  if (el.textContent !== text) el.textContent = text;
}

export function applyColorScheme(doc, theme) {
  if (!doc?.head) return;
  const scheme = schemeOf(theme);
  let el = doc.querySelector('meta[name="color-scheme"]');
  if (!scheme) {
    el?.remove();
    return;
  }
  if (!el) {
    el = doc.createElement('meta');
    el.setAttribute('name', 'color-scheme');
    const themeColor = doc.querySelector('meta[name="theme-color"]');
    if (themeColor) themeColor.after(el);
    else doc.head.append(el);
  }
  if (el.getAttribute('content') !== scheme) el.setAttribute('content', scheme);
}

export function applyRoleColors(doc, theme) {
  if (!doc?.head) return;
  let el = doc.getElementById('role-colors');
  const text = roleColorsStyle(theme);
  if (!el) {
    el = doc.createElement('style');
    el.id = 'role-colors';
    doc.head.prepend(el);
  }
  if (el.textContent.trim() !== text) el.textContent = text;
}

export function applyTheme(doc, theme, fonts) {
  applyRoleColors(doc, theme);
  applyThemeVars(doc, theme, fonts);
  applyColorScheme(doc, theme);
}

export function applyPagePalette(doc, page) {
  const view = doc?.querySelector?.('[data-router-view]');
  if (!view) return;
  const value = pagePaletteAttr(page);
  if (value) view.dataset.palette = value;
  else delete view.dataset.palette;
  applyPalette(value, doc);
}

export function applyHeaderRows(doc, header) {
  if (!doc?.head) return;
  const css = headerRowsCss(header);
  let el = doc.getElementById('header-rows');
  if (!css) return void el?.remove();
  if (!el) {
    el = doc.createElement('style');
    el.id = 'header-rows';
    doc.head.append(el);
  }
  if (el.textContent.trim() !== css) el.textContent = css;
}

export function applyHeaderMenu(doc, header) {
  const nav = doc?.querySelector?.('[data-header-menu]');
  if (nav && !nav.hasAttribute?.('data-header-item')) {
    const style = areaStyle(areaOf(header));
    if (nav.style.cssText !== style) nav.style.cssText = style;
  }
  for (const [id, key] of Object.entries(HEADER_AREAS)) {
    const el = doc?.querySelector?.(`[data-header-grid] > [data-header-item="${id}"]`);
    if (!el) continue;
    const area = areaOf(header, key);
    const size = id === 'logo' ? logoSizeStyle(header?.logoSize) : '';
    const style = [size, areaStyle(area)].filter(Boolean).join(';');
    if (el.style.cssText !== style) el.style.cssText = style;
    el.toggleAttribute('data-placed', !!area);
  }
}

export function applyHeaderRoleColors(doc, header) {
  const next = roleColorsClass(header?.roleColorsName);
  for (const el of doc?.querySelectorAll?.('[data-header], [data-phone-menu]') || []) {
    for (const c of [...el.classList]) if (c.startsWith('rc-') && c !== next) el.classList.remove(c);
    if (next) el.classList.add(next);
  }
}

export function applyHeaderSurface(doc, header) {
  const el = doc?.querySelector?.('[data-header]');
  if (!el) return;
  const border = headerBorderOf(header?.border);
  const borderColor = headerBorderColorOf(header?.borderColor);
  const shadow = headerShadowOf(header?.shadow);
  if (border !== 'none') {
    el.setAttribute('data-border', border);
    if (borderColor !== 'line') el.setAttribute('data-border-color', borderColor);
    else el.removeAttribute('data-border-color');
  } else {
    el.removeAttribute('data-border');
    el.removeAttribute('data-border-color');
  }
  if (shadow !== 'none') el.setAttribute('data-shadow', shadow);
  else el.removeAttribute('data-shadow');
  if (headerPositionOf(header?.position) === 'static') el.setAttribute('data-position', 'static');
  else el.removeAttribute('data-position');
  el.toggleAttribute('data-overlay', headerOverlayOf(header?.overlay));
}
