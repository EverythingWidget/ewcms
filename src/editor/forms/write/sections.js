import { heightOf, phoneHeightOf, rowsOf } from '../../../render/layout/index.js';
import { DIVIDER_SHAPES } from '../../../render/layout/divider.js';
import {
  setPhoneDividerHeight,
  setPhoneHeight,
  setSection,
  setSectionBackground,
  setSectionDivider,
  setSectionRows,
} from '../../overlay/layout-ops.js';
import { shownSection } from '../../lib/item-section.js';
import { omit, sectionIndex } from './shared.js';

export function writeSectionField(live, f, value) {
  const at = sectionIndex(live, f);
  if (at < 0) return;
  const key = String(f.pointer || f.ptr)
    .split('/')
    .pop();
  const next = f.omitEmpty && !String(value ?? '').trim() ? undefined : omit(value, f.unset);
  setSection(live.store, f.file, at, { [key]: next }, f.key);
}

export function writeSectionHeight(live, f, value, ctx) {
  const at = sectionIndex(live, f);
  if (at < 0) return;
  const phone = f.pointer === '/phone/height' || !!ctx.phone;
  const s = shownSection(live.store, f.file, at);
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

export function writeSectionRows(live, f, value, ctx) {
  const at = sectionIndex(live, f);
  if (at < 0 || typeof value !== 'number' || !Number.isFinite(value)) return;
  const phone = f.pointer === '/phone/rows/min' || !!ctx.phone;
  setSectionRows(live.store, f.file, at, value, {
    phone,
    key: `section:${f.file}#${at}/${phone ? 'phone/' : ''}rows/min`,
  });
}

export function writeBackground(live, f, value) {
  const at = sectionIndex(live, f);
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

export function writeDivider(live, f, value) {
  const at = sectionIndex(live, f);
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
  if (f.pointer === '/phone/divider/height')
    return setPhoneDividerHeight(live.store, f.file, at, stored, f.key);
  setSectionDivider(live.store, f.file, at, { [key]: stored }, f.key);
}
