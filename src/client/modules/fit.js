const WATCH = '.wgt:has(.ts[data-fit])';
const LINE = '.ts[data-fit]';
const MIN = 0.05;
const MAX = 40;
const FIT_UNDER_EDGE = 0.995;

function lineWidth(line) {
  const was = line.style.width;
  line.style.width = 'max-content';
  const w = line.getBoundingClientRect().width;
  line.style.width = was;
  return w;
}

function indentOf(line, room) {
  const v = getComputedStyle(line).textIndent;
  const n = parseFloat(v) || 0;
  return v.endsWith('%') ? (n / 100) * room : n;
}

export function fitFactor(room, widths, indents = []) {
  if (!(room > 0)) return 1;
  let k = Infinity;
  widths.forEach((w, i) => {
    if (w > 0) k = Math.min(k, Math.max(0, room - (indents[i] || 0)) / w);
  });
  if (k === Infinity) return 1;
  return Math.min(MAX, Math.max(MIN, Math.floor(k * FIT_UNDER_EDGE * 1000) / 1000));
}

const lastFit = new WeakMap();
export function fitOne(el) {
  const body = el.matches('.text') ? el : el.querySelector('.text__body, .text') || el.firstElementChild;
  if (!body) return;
  const cs = getComputedStyle(body);
  const room = body.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  if (!(room > 0)) return;
  const text = body.innerHTML.replace(/ style="[^"]*"/g, '');
  const key = `${room}|${text}`;
  const lines = [...body.querySelectorAll(LINE)];
  const was = lastFit.get(el);
  // same line elements, not just size and text: a line made by re-entering edit has no --tkf yet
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
  lastFit.set(el, { key, lines });
}

export function fitText(view) {
  let raf = 0;
  const dirty = new Set();
  const watched = new Set();
  const clear = (el) => lastFit.delete(el);
  const run = () => {
    raf = 0;
    for (const el of dirty) {
      if (el.isConnected && el.matches(WATCH)) fitOne(el);
      else {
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
  // an Auto widget's height is its text, so only a width change, or a fixed-height widget's height, refits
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
  const watch = (again) =>
    view.querySelectorAll(WATCH).forEach((el) => {
      if (again) lastFit.delete(el);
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
