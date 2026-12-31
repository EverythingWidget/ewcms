import { resolveRows, rowsFor } from '../../render/layout/flow.js';
import { COLS, MCOLS, cellOf } from '../../render/layout/grid.js';
import { areaOfEl, linkOfEl, widthOf } from '../../render/layout/geometry.js';

const VARS = ['--fr', '--frs'];
const SECTION_VARS = ['--frows'];

const widgetsOf = (sec) => [...sec.children].filter((n) => n.matches('.wgt'));

function set(el, name, value) {
  if (el.style.getPropertyValue(name) === String(value)) return false;
  el.style.setProperty(name, value);
  return true;
}

function clear(sec) {
  let changed = false;
  for (const el of widgetsOf(sec))
    for (const v of VARS)
      if (el.style.getPropertyValue(v)) {
        el.style.removeProperty(v);
        changed = true;
      }
  for (const v of SECTION_VARS)
    if (sec.style.getPropertyValue(v)) {
      sec.style.removeProperty(v);
      changed = true;
    }
  return changed;
}

function minHeightOf(sec, cs) {
  const min = parseFloat(cs.minHeight);
  if (!(min > 0)) return Infinity;
  return min - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
}

function cellBox(sec) {
  const parent = sec.parentElement;
  return parent?.classList.contains('car__slide') ? parent : sec;
}

function readSection(sec, phone, row, css) {
  const cs = css(sec);
  const avail = minHeightOf(sec, cs);
  const cap = Math.floor(avail / row + 0.01);
  const items = [];
  const els = new Map();
  for (const el of widgetsOf(sec)) {
    if (el.hidden || el.hasAttribute('hidden') || el.classList.contains(phone ? 'wgt--m-hidden' : 'wgt--d-hidden')) continue;
    const area = areaOfEl(el, phone);
    const id = el.dataset.widget || el.dataset.tw || el.dataset.lead || `b${els.size}`;
    const kind = el.classList.contains('wgt--aspect')
      ? 'aspect'
      : el.classList.contains('wgt--auto')
        ? 'auto'
        : 'rows';
    const h = el.getBoundingClientRect().height;
    let fit = rowsFor(h, row);
    if (h <= avail + 0.5) fit = Math.min(fit, Math.max(1, cap - area.row + 1));
    const need = kind === 'rows' ? null : fit;
    items.push({ id, ...area, need, link: linkOfEl(el, phone) });
    els.set(id, el);
  }
  return { items, els, row };
}

function spilt(els, at, row, css) {
  let end = 0;
  for (const [id, el] of els) {
    if (el.classList.contains('wgt--auto') || el.classList.contains('wgt--aspect')) continue;
    if (el.scrollHeight <= el.clientHeight + 1) continue;
    if (css(el).overflowY !== 'visible') continue;
    end = Math.max(end, at[id].row + Math.ceil(el.scrollHeight / row - 0.01) - 1);
  }
  return end;
}

function writeSection(sec, phone, { items, els, row }, css) {
  const min = parseInt(sec.style.getPropertyValue(phone ? '--mminrows' : '--minrows'), 10) || 0;
  const stored = min
    ? 1
    : parseInt(sec.style.getPropertyValue(phone ? '--mrows' : '--rows'), 10) || 1;
  const resolved = resolveRows(items, stored);
  const { at } = resolved;
  let changed = false;
  for (const [id, el] of els) {
    const a = at[id];
    if (set(el, '--fr', a.row)) changed = true;
    if (set(el, '--frs', a.rows)) changed = true;
  }
  const rows = Math.max(resolved.rows, min, spilt(els, at, row, css));
  if (set(sec, '--frows', rows)) changed = true;
  return changed;
}

export function flowSections(root, phone) {
  const win = (root.ownerDocument || root).defaultView;
  const css = (el) => win.getComputedStyle(el);
  let changed = false;
  const secs = [];
  const stacked = [];
  for (const sec of root.querySelectorAll('.sec')) {
    if (sec.hidden) changed = clear(sec) || changed;
    else if (sec.classList.contains('sec--stacked')) {
      changed = clear(sec) || changed;
      stacked.push(sec);
    } else secs.push({ sec });
  }
  for (const sec of stacked) {
    const cell = cellOf(widthOf(css(cellBox(sec))), phone ? MCOLS : COLS);
    if (cell && set(sec, '--cell', `${cell}px`)) changed = true;
  }
  for (const s of secs) s.cell = cellOf(widthOf(css(cellBox(s.sec))), phone ? MCOLS : COLS);
  for (const s of secs) if (s.cell && set(s.sec, '--cell', `${s.cell}px`)) changed = true;
  for (const s of secs) s.sec.classList.add('sec--measure');
  for (const s of secs) {
    const row = s.cell || parseFloat(css(s.sec).getPropertyValue('--cell')) || 8;
    s.read = readSection(s.sec, phone, row, css);
  }
  for (const s of secs) s.sec.classList.remove('sec--measure');
  for (const s of secs) if (writeSection(s.sec, phone, s.read, css)) changed = true;
  return changed;
}
