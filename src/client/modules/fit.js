/**
 * A Text widget's live sizes (src/render/layout/type.js), worked out in the page and the editor's
 * preview alike:
 *
 *   Full-width line   a line with "fit": true ([data-fit], src/render/text.js) fills the widget's width,
 *               on one line: --tkf on that line (_layout.scss: its style's size in cells × it).
 *               Never by its height; the other lines keep their style's size.
 *
 * Sizes are linear in --tkf, so one measurement does a line: its width at --tkf 1, then
 * room / width. Worked out on load and whenever the widget's WIDTH (a fixed-height widget: its
 * height too) or its text changes (fonts loading, the editor's typing), at most once a frame;
 * the height it gives an Auto widget is not a change, so no loop.
 */
const WATCH = '.wgt:has(.ts[data-fit])';
const LINE = '.ts[data-fit]';
const MIN = 0.05;
const MAX = 40;

/** A line's text width at the current --tkf (as wide as its content, whatever its alignment). */
function lineWidth(line) {
  const was = line.style.width;
  line.style.width = 'max-content';
  const w = line.getBoundingClientRect().width;
  line.style.width = was;
  return w;
}

/** A line's indent (a style's text-indent, a % of the widget: it doesn't grow with the text). */
function indentOf(line, room) {
  const v = getComputedStyle(line).textIndent;
  const n = parseFloat(v) || 0;
  return v.endsWith('%') ? (n / 100) * room : n;
}

/**
 * The factor that makes the longest line fill `room`: each line's text `widths` (measured at 1)
 * after its fixed `indents` (px, not scaled).
 */
export function fitFactor(room, widths, indents = []) {
  if (!(room > 0)) return 1;
  let k = Infinity;
  widths.forEach((w, i) => {
    if (w > 0) k = Math.min(k, Math.max(0, room - (indents[i] || 0)) / w);
  });
  if (k === Infinity) return 1;
  // a hair under: rounding never pushes the longest line over the edge
  return Math.min(MAX, Math.max(MIN, Math.floor(k * 0.995 * 1000) / 1000));
}

// a widget's last fit: what it was measured with (its size, its text)
const cache = new WeakMap();
/** Every fit line's --tkf; only when it changed. */
export function fitOne(el) {
  const body = el.querySelector('.text__body') || el.firstElementChild;
  if (!body) return;
  const cs = getComputedStyle(body);
  const room = body.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  if (!(room > 0)) return;
  const text = body.innerHTML.replace(/ style="[^"]*"/g, '');
  const key = `${room}|${text}`;
  const lines = [...body.querySelectorAll(LINE)];
  const was = cache.get(el);
  // the same size and text, and every fit line is one measured then (a new line made by
  // entering the edit again has no --tkf yet, #128)
  if (
    was?.key === key &&
    was.lines.length === lines.length &&
    lines.every((line, i) => line === was.lines[i])
  )
    return;
  for (const line of lines) {
    line.style.setProperty('--tkf', '1');
    line.style.setProperty(
      '--tkf',
      String(fitFactor(room, [lineWidth(line)], [indentOf(line, room)])),
    );
  }
  cache.set(el, { key, lines });
}

export function fitText(view) {
  let raf = 0;
  const dirty = new Set();
  const watched = new Set();
  const clear = (el) => cache.delete(el);
  const run = () => {
    raf = 0;
    for (const el of dirty) {
      if (el.isConnected && el.matches(WATCH)) fitOne(el);
      else {
        // gone (a section rendered again), or no fit lines any more
        ro.unobserve(el);
        watched.delete(el);
        if (el.isConnected) clear(el);
      }
    }
    dirty.clear();
  };
  const queue = (el) => {
    dirty.add(el);
    if (!raf) raf = requestAnimationFrame(run);
  };
  const observe = (el) => {
    if (!watched.has(el)) (watched.add(el), ro.observe(el));
    queue(el);
  };
  // its width changing (a fixed-height widget: its height too); the height its text gives an
  // Auto widget is not a change
  const sizes = new WeakMap();
  const ro = new ResizeObserver((entries) =>
    entries.forEach((e) => {
      const t = e.target;
      const s = `${e.contentRect.width}|${t.matches('.wgt--auto') ? '' : e.contentRect.height}`;
      if (sizes.get(t) === s) return;
      sizes.set(t, s);
      queue(t);
    }),
  );
  // widgets that get a fit line later (the editor), and the text typed in them
  const mo = new MutationObserver((list) => {
    for (const m of list) {
      const t = m.target.nodeType === 1 ? m.target : m.target.parentElement;
      const el = t?.closest?.('.wgt');
      if (el && (el.matches(WATCH) || watched.has(el))) {
        if (el.matches(WATCH)) observe(el);
        else queue(el);
      }
      for (const n of m.addedNodes || [])
        if (n.nodeType === 1) {
          if (n.matches('.wgt') && n.matches(WATCH)) observe(n);
          n.querySelectorAll?.(WATCH).forEach(observe);
        }
    }
  });
  // (fonts loaded: every widget measured again, its text and box the same or not)
  const watch = (again) =>
    view.querySelectorAll(WATCH).forEach((el) => {
      if (again) cache.delete(el);
      observe(el);
    });
  watch();
  mo.observe(view, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['class', 'data-fit'],
  });
  document.fonts?.ready.then(() => watch(true));
  return () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
    mo.disconnect();
  };
}
