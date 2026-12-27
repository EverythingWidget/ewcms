import { makesLoop } from '../../render/layout/index.js';
import { boxOf } from '../../render/layout/geometry.js';
import { selectLink } from '../svelte/state/ui.svelte.js';
import { detachPlace } from '../lib/detach-place.js';

export const DOT = 12;
const REACH = 24;
export const SVG = 'http://www.w3.org/2000/svg';

export function createOverlayLinks(ctx) {
  const {
    S,
    ui,
    arranging,
    tplOpen,
    tplSec,
    live,
    widgetsIn,
    widgetEl,
    idOf,
    secOf,
    isPhone,
    widgetOf,
    placesOf,
    linkOfEl,
    place,
    noSelect,
    kick,
    onlink,
    escKeys,
  } = ctx;

  const curve = (x1, y1, x2, y2) => {
    const k = Math.max(16, Math.abs(y2 - y1) / 2);
    return `M${x1} ${y1}C${x1} ${y1 + k} ${x2} ${y2 - k} ${x2} ${y2}`;
  };
  const bottomDot = (r) => [r.x + r.w / 2, r.y + r.h + DOT];
  const topDot = (r) => [r.x + r.w / 2, r.y - DOT];

  const linkEls = new Map();
  let svgSize = '';
  let tempPath = null;
  const R = (v) => Math.round(v * 10) / 10;
  const attr = (n, k, v) => {
    if (n.getAttribute(k) !== v) n.setAttribute(k, v);
  };
  function joinEl(id) {
    const n = S.doc.createElement('div');
    n.className = 'join';
    n.dataset.link = id;
    n.innerHTML =
      '<i class="join__bar"></i><i class="join__cap join__cap--l"></i><i class="join__cap join__cap--r"></i><button type="button" class="detach" data-detach="">Detach</button>';
    n.querySelector('.detach').dataset.detach = id;
    n.querySelector('.detach').addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0) return;
      ev.preventDefault();
      ev.stopPropagation();
      const el = widgetEl(id);
      selectLink(null);
      if (el && linkOfEl(el)) onlink(id, null, 0, { phone: isPhone(), row: shownRow(el) });
    });
    return n;
  }
  function placeJoin(n, lead, el, flush, near) {
    if (!flush) {
      n.hidden = true;
      return;
    }
    const a = boxOf(lead, S.win);
    const b = boxOf(el, S.win);
    const left = Math.max(a.x, b.x);
    const right = Math.min(a.x + a.w, b.x + b.w);
    n.hidden = false;
    n.classList.toggle('is-near', near);
    n.style.left = `${R(left - 2)}px`;
    n.style.top = `${R(b.y - 6)}px`;
    const bar = Math.max(8, right - left + 4);
    n.style.width = `${R(bar)}px`;
    const btn = n.querySelector('.detach');
    if (btn) {
      const { x, y, from } = detachPlace(bar, btn.offsetWidth || 60);
      btn.style.left = `${R(x)}px`;
      btn.style.top = '50%';
      btn.style.translate = from === 'right' ? (y ? `-100% ${y}px` : '-100% -50%') : y ? `0 ${y}px` : '0 -50%';
    }
  }
  function resetLinks() {
    linkEls.clear();
    svgSize = '';
    tempPath = null;
  }
  const svgEl = (tag, cls) => {
    const n = S.doc.createElementNS(SVG, tag);
    n.setAttribute('class', cls);
    return n;
  };
  function tagRect() {
    if (S.els.sel.hidden) return null;
    const r = S.els.label.getBoundingClientRect();
    return r.width
      ? { x: r.left + S.win.scrollX, y: r.top + S.win.scrollY, w: r.width, h: r.height }
      : null;
  }
  function gapAt(mx, my, text, tag) {
    const w = text.length * 7.3;
    let x = mx - 6;
    const y = my + 4;
    if (
      tag &&
      x > tag.x - 4 &&
      x - w < tag.x + tag.w + 4 &&
      y > tag.y - 4 &&
      y - 12 < tag.y + tag.h + 4
    )
      x = tag.x - 8;
    return [R(x), R(y)];
  }

  function drawLinks() {
    const h = S.doc.documentElement;
    const body = S.doc.body;
    const size = `${body.scrollWidth}x${body.scrollHeight}`;
    if (size !== svgSize) {
      svgSize = size;
      S.els.links.setAttribute('width', 0);
      S.els.links.setAttribute('height', 0);
      S.els.links.setAttribute('width', h.scrollWidth);
      S.els.links.setAttribute('height', h.scrollHeight);
    }
    const seen = new Set();
    const tag = tagRect();
    if (arranging())
      for (const sec of tplOpen()
        ? [tplSec()].filter(Boolean)
        : S.doc.querySelectorAll('[data-sec]:not([hidden])'))
        for (const el of live(sec) ? widgetsIn(sec) : []) {
          const l = linkOfEl(el);
          if (!l || el.hidden || S.linking?.el === el) continue;
          const lead = widgetsIn(sec).find((n) => idOf(n) === l.to);
          if (!lead || lead.hidden) continue;
          const [x1, y1] = bottomDot(boxOf(lead, S.win)).map(R);
          const [x2, y2] = topDot(boxOf(el, S.win)).map(R);
          const id = idOf(el);
          seen.add(id);
          let e = linkEls.get(id);
          if (!e) {
            e = {
              line: svgEl('path', 'link'),
              hit: svgEl('path', 'hit'),
              gap: svgEl('text', 'gap'),
              join: joinEl(id),
            };
            e.hit.dataset.link = id;
            e.gap.setAttribute('text-anchor', 'end');
            S.els.links.append(e.line, e.hit, e.gap);
            S.els.joins.append(e.join);
            linkEls.set(id, e);
          }
          const gap = gapOf(id, l);
          const flush = gap === 0;
          const near = [ui.widget, ui.link].includes(id) || ui.widget === l.to;
          const d = flush ? '' : curve(x1, y1, x2, y2);
          attr(e.line, 'd', d);
          attr(e.hit, 'd', d);
          attr(e.line, 'class', ui.link === id ? 'link is-sel' : 'link');
          e.line.style.display = flush ? 'none' : '';
          e.hit.style.display = flush ? 'none' : '';
          e.gap.style.display = flush || !near ? 'none' : '';
          if (near && !flush) {
            const text = `gap ${gap}`;
            if (e.gap.textContent !== text) e.gap.textContent = text;
            const [gx, gy] = gapAt((x1 + x2) / 2, (y1 + y2) / 2, text, tag);
            attr(e.gap, 'x', `${gx}`);
            attr(e.gap, 'y', `${gy}`);
          }
          placeJoin(e.join, lead, el, flush, near);
        }
    for (const [id, e] of linkEls)
      if (!seen.has(id)) {
        e.line.remove();
        e.hit.remove();
        e.gap.remove();
        e.join?.remove();
        linkEls.delete(id);
      }
    if (S.linking?.to) {
      tempPath ??= S.els.links.appendChild(svgEl('path', 'link is-temp'));
      attr(tempPath, 'd', curve(...S.linking.to.map(R), ...S.linking.from.map(R)));
    } else if (tempPath) {
      tempPath.remove();
      tempPath = null;
    }
  }

  const gapOf = (id, l) => (S.drag?.id === id && S.drag.gap != null ? S.drag.gap : l.gap);

  function startLink(e, el) {
    e.preventDefault();
    e.stopPropagation();
    selectLink(null);
    const id = idOf(el);
    const sec = secOf(el);
    const phone = isPhone();
    const widgets = widgetsIn(sec)
      .map((n) => widgetOf(idOf(n)))
      .filter(Boolean);
    const targets = showTargets(el, sec, phone, widgets);
    S.linking = {
      el,
      id,
      sec,
      phone,
      targets,
      near: null,
      from: topDot(boxOf(el, S.win)),
      to: null,
    };
    noSelect(true);
    S.win.addEventListener('pointermove', moveLink, true);
    S.win.addEventListener('pointerup', endLink, true);
    escKeys(cancelLink, true);
    kick();
  }

  function showTargets(el, sec = secOf(el), phone = isPhone(), widgets = null) {
    const id = idOf(el);
    widgets ??= widgetsIn(sec)
      .map((n) => widgetOf(idOf(n)))
      .filter(Boolean);
    const targets = widgetsIn(sec)
      .filter((n) => n !== el && !n.hidden && !makesLoop(widgets, id, idOf(n), phone))
      .map((n) => {
        const r = boxOf(n, S.win);
        const [x, y] = bottomDot(r);
        const frame = S.doc.createElement('div');
        frame.className = 'tframe';
        place(frame, r);
        const dot = S.doc.createElement('i');
        dot.className = 'target';
        dot.style.left = `${x}px`;
        dot.style.top = `${y}px`;
        return { id: idOf(n), x, y, dot, frame };
      });
    S.els.targets.replaceChildren(...targets.flatMap((t) => [t.frame, t.dot]));
    return targets;
  }

  function moveLink(e) {
    const p = [e.clientX + S.win.scrollX, e.clientY + S.win.scrollY];
    let near = null;
    let best = REACH;
    for (const t of S.linking.targets) {
      const d = Math.hypot(t.x - p[0], t.y - p[1]);
      if (d <= best) {
        best = d;
        near = t;
      }
    }
    for (const t of S.linking.targets) {
      t.dot.classList.toggle('is-near', t === near);
      t.frame.classList.toggle('is-near', t === near);
    }
    S.linking.near = near;
    S.linking.to = near ? [near.x, near.y] : p;
  }

  function stopLink() {
    noSelect(false);
    S.win.removeEventListener('pointermove', moveLink, true);
    S.win.removeEventListener('pointerup', endLink, true);
    escKeys(cancelLink, false);
    S.els.targets.replaceChildren();
    S.linking = null;
  }

  function endLink() {
    const { el, id, sec, phone, near } = S.linking;
    const was = linkOfEl(el);
    stopLink();
    if (near) {
      const places = placesOf(sec, phone);
      const a = places[near.id];
      const b = places[id];
      if (a && b && (was?.to !== near.id || was.gap !== b.row - (a.row + a.rows)))
        onlink(id, near.id, b.row - (a.row + a.rows), { phone });
    } else if (was) onlink(id, null, 0, { phone, row: shownRow(el) });
  }

  const shownRow = (el) => parseInt(el.style.getPropertyValue('--fr'), 10) || undefined;

  function cancelLink(e) {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    stopLink();
  }

  function deleteLink() {
    const id = ui.link;
    if (!id) return false;
    selectLink(null);
    const el = widgetEl(id);
    if (el && linkOfEl(el)) onlink(id, null, 0, { phone: isPhone(), row: shownRow(el) });
    return true;
  }

  return { drawLinks, resetLinks, startLink, showTargets, deleteLink };
}
