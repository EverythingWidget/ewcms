import { COLS, MCOLS, PHONE_MQ, cellOf } from '../render/layout/grid.js';
import { resolveRows, rowsFor } from '../render/layout/flow.js';
import { areaOfEl, linkOfEl, widthOf } from '../render/layout/geometry.js';

const selectorOf = (id) => `[data-widget="${CSS.escape(id)}"], [data-tw="${CSS.escape(id)}"]`;

export function shownRows(doc, ids, { phone = false } = {}) {
  const out = {};
  const win = doc?.defaultView;
  if (!win || win.matchMedia(PHONE_MQ).matches !== phone) return out;
  for (const id of ids) {
    const el = doc.querySelector(selectorOf(id));
    if (!el || el.hidden) continue;
    const st = win.getComputedStyle(el);
    const row = parseInt(
      el.style.getPropertyValue('--fr') || st.getPropertyValue(phone ? '--mr' : '--r'),
      10,
    );
    const cell = parseFloat(win.getComputedStyle(el.parentElement).getPropertyValue('--cell'));
    const tall = cell > 0 ? Math.ceil(el.getBoundingClientRect().height / cell - 0.01) : 0;
    const flowed = parseInt(el.style.getPropertyValue('--frs'), 10) || 0;
    const stored = el.classList.contains('wgt--auto')
      ? 0
      : parseInt(st.getPropertyValue(phone ? '--mrs' : '--rs'), 10) || 0;
    const rows = Math.max(flowed || stored, tall);
    if (row > 0 && rows > 0) out[id] = { row, rows };
  }
  return out;
}

// The phone preview's frame (App.svelte .app__stage.is-phone .app__frame), less its border.
const PHONE_FRAME = { width: 388, height: 840 };

/** The size the preview frame has on desktop: the stage's content box, less the frame's border. */
function desktopSize(frame) {
  const stage = frame.closest('.app__stage') || frame.parentElement;
  const cs = frame.ownerDocument.defaultView.getComputedStyle(stage);
  const borderX = frame.offsetWidth - frame.clientWidth;
  const borderY = frame.offsetHeight - frame.clientHeight;
  return {
    width: stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - borderX,
    height: stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - borderY,
  };
}


/**
 * Flow the sections of a script-less copy of the preview as the page's rows module does
 * (src/client/modules/rows.js flowAll): cells, measure each widget as tall as its content, then
 * resolve links and write --fr / --frs.
 */
function flowCopy(doc, phone) {
  const win = doc.defaultView;
  const css = (el) => win.getComputedStyle(el);
  const secs = [...doc.querySelectorAll('.sec')].filter((sec) => !sec.hidden);
  const cells = secs.map((sec) => cellOf(widthOf(css(sec)), phone ? MCOLS : COLS));
  secs.forEach((sec, i) => cells[i] && sec.style.setProperty('--cell', `${cells[i]}px`));
  for (const sec of secs) sec.classList.add('sec--measure');
  const reads = secs.map((sec, i) => {
    const cs = css(sec);
    const min = parseFloat(cs.minHeight);
    const avail =
      min > 0 ? min - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) : Infinity;
    const row = cells[i] || parseFloat(cs.getPropertyValue('--cell')) || 8;
    const cap = Math.floor(avail / row + 0.01);
    const items = [];
    const els = new Map();
    for (const el of [...sec.children].filter((n) => n.matches('.wgt'))) {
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
      if (h <= avail + 0.5) fit = Math.min(fit, Math.max(1, cap - area.row + 1));
      items.push({ id, ...area, need: kind === 'rows' ? null : fit, link: linkOfEl(el, phone) });
      els.set(id, el);
    }
    return { items, els };
  });
  for (const sec of secs) sec.classList.remove('sec--measure');
  secs.forEach((sec, i) => {
    const min = parseInt(sec.style.getPropertyValue(phone ? '--mminrows' : '--minrows'), 10) || 0;
    const stored = min
      ? 1
      : parseInt(sec.style.getPropertyValue(phone ? '--mrows' : '--rows'), 10) || 1;
    const { at } = resolveRows(reads[i].items, stored);
    for (const [id, el] of reads[i].els) {
      el.style.setProperty('--fr', String(at[id].row));
      el.style.setProperty('--frs', String(at[id].rows));
    }
  });
}

/**
 * The rows `ids` show in the view `phone` (true: the phone layout, false: desktop), measured in
 * the preview when it shows that view, else in a hidden copy of the preview at that view's size
 * (#102): adding a widget measures both views whichever view the preview is in.
 */
export async function shownRowsIn(doc, ids, phone = false) {
  const win = doc?.defaultView;
  if (!win) return {};
  if (win.matchMedia(PHONE_MQ).matches === phone) return shownRows(doc, ids, { phone });
  const frame = win.frameElement;
  if (!frame) return {};
  const host = frame.ownerDocument;
  const size = phone ? PHONE_FRAME : desktopSize(frame);
  const copy = host.createElement('iframe');
  copy.setAttribute('aria-hidden', 'true');
  copy.tabIndex = -1;
  copy.setAttribute('sandbox', 'allow-same-origin');
  copy.style.cssText = `position:fixed;left:-10000px;top:0;width:${size.width}px;height:${size.height}px;border:0;visibility:hidden;pointer-events:none`;
  const loaded = new Promise((resolve) => {
    copy.addEventListener('load', resolve, { once: true });
    setTimeout(resolve, 8000);
  });
  // a copy of the preview as it is now, not a new load of its draft (which the preview follows)
  copy.srcdoc = `<!doctype html>${doc.documentElement.outerHTML}`;
  host.body.append(copy);
  try {
    await loaded;
    const inner = copy.contentDocument;
    if (!inner) return {};
    await inner.fonts?.ready;
    const view = copy.contentWindow;
    await new Promise((r) => view.requestAnimationFrame(() => view.requestAnimationFrame(r)));
    await new Promise((r) => setTimeout(r, 250));
    flowCopy(inner, phone);
    return shownRows(inner, ids, { phone });
  } finally {
    copy.remove();
  }
}

/** Both views' shown rows: { shown, shownPhone }. `phoneToo`: also the phone layout. */
export async function shownRowsBoth(doc, ids, { phoneToo = true } = {}) {
  const shown = await shownRowsIn(doc, ids, false);
  const shownPhone = phoneToo ? await shownRowsIn(doc, ids, true) : {};
  return { shown, shownPhone };
}
