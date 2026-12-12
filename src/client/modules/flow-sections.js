/**
 * The rows engine, one function for every document that is laid out (the page's rows module,
 * src/client/modules/rows.js, and the editor's hidden copy of the preview, src/editor/shown-rows.js):
 * flowSections(root, phone) works out every section's cell and every widget's real rows (--cell,
 * --fr, --frs on the widgets, --frows on the sections; see rows.js for what they mean) from how
 * the widgets measure now, in the view `phone` (true: the phone grid, false: desktop). It reads
 * layout of the document `root` belongs to, so it also flows a document in an iframe.
 */
import { resolveRows, rowsFor } from '../../render/layout/flow.js';
import { COLS, MCOLS, cellOf } from '../../render/layout/grid.js';
import { areaOfEl, linkOfEl, widthOf } from '../../render/layout/geometry.js';

const VARS = ['--fr', '--frs'];
const SECTION_VARS = ['--frows'];

/** The widgets of a section: its children. */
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

/** The height a section has at least (its min-height), inside its padding (else Infinity). */
function minHeightOf(sec, cs) {
  const min = parseFloat(cs.minHeight); // 'auto' (fit): NaN
  if (!(min > 0)) return Infinity;
  return min - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
}

/** A section's widgets as they measure now (inside .sec--measure): the items resolveRows takes. */
function readSection(sec, phone, row, css) {
  const cs = css(sec);
  const avail = minHeightOf(sec, cs);
  const cap = Math.floor(avail / row + 0.01);
  const items = [];
  const els = new Map();
  for (const el of widgetsOf(sec)) {
    if (el.hidden) continue;
    const area = areaOfEl(el, phone);
    const id = el.dataset.widget || el.dataset.tw || el.dataset.lead || `b${els.size}`;
    const kind = el.classList.contains('wgt--aspect')
      ? 'aspect'
      : el.classList.contains('wgt--auto')
        ? 'auto'
        : 'rows';
    const h = el.getBoundingClientRect().height;
    let fit = rowsFor(h, row);
    // it fits the section's minimum height: not taller than the rows that holds
    if (h <= avail + 0.5) fit = Math.min(fit, Math.max(1, cap - area.row + 1));
    // fixed rows: its own, whatever its content
    const need = kind === 'rows' ? null : fit;
    items.push({ id, ...area, need, link: linkOfEl(el, phone) });
    els.set(id, el);
  }
  return { items, els, row };
}

/**
 * The row a section's fixed-rows widgets' content reaches when it spills out of their rows
 * (text longer than they hold; 0 when none does): a section that isn't custom (that's its rows)
 * reaches down to it, so it never runs over the next section. The widget keeps its rows.
 */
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

/** Write a section's resolved rows; true when something moved. */
function writeSection(sec, phone, { items, els, row }, css) {
  // a custom height: exactly its rows, or its content's when that needs more (the empty rows
  // below its last widget don't stack on top of a grown widget's)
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
  const rows = Math.max(resolved.rows, min, min ? 0 : spilt(els, at, row, css));
  if (set(sec, '--frows', rows)) changed = true;
  return changed;
}

/**
 * Flow every section of `root` (an element or a document) in the view `phone`; true when
 * something moved. In passes, so the page is laid out about once, not once per section: read
 * every width, write every --cell; measure every widget (all sections in .sec--measure at once);
 * write every row.
 */
export function flowSections(root, phone) {
  const win = (root.ownerDocument || root).defaultView;
  const css = (el) => win.getComputedStyle(el);
  let changed = false;
  const secs = [];
  for (const sec of root.querySelectorAll('.sec')) {
    if (sec.hidden) changed = clear(sec) || changed;
    else secs.push({ sec });
  }
  // 1. cells: read every width, then write
  for (const s of secs) s.cell = cellOf(widthOf(css(s.sec)), phone ? MCOLS : COLS);
  for (const s of secs) if (s.cell && set(s.sec, '--cell', `${s.cell}px`)) changed = true;
  // 2. measure: every section's widgets as tall as their content, read in one go
  for (const s of secs) s.sec.classList.add('sec--measure');
  for (const s of secs) {
    // no width now (hidden by an ancestor): its last cell, else a guess (it measures 0 anyway)
    const row = s.cell || parseFloat(css(s.sec).getPropertyValue('--cell')) || 8;
    s.read = readSection(s.sec, phone, row, css);
  }
  for (const s of secs) s.sec.classList.remove('sec--measure');
  // 3. write the rows
  for (const s of secs) if (writeSection(s.sec, phone, s.read, css)) changed = true;
  return changed;
}
