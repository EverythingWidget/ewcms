import { sizeOf } from '../../render/layout/index.js';
import { templateHit } from '../lib/template-hit.js';
import {
  flowAreas,
  linkOfEl as linkAttr,
  boxOf,
  rectOf,
  tracksOf,
} from '../../render/layout/geometry.js';
import { PHONE_MAX } from '../../render/layout/grid.js';
import { selectedIds, toggle } from './multi-select.js';
import { createOverlayDrag } from './overlay-drag.js';
import { createOverlayLinks, DOT, SVG } from './overlay-links.js';
import { createOverlayRows } from './overlay-rows.js';
import { createOverlaySelect } from './overlay-select.js';
import { createOverlayTable } from './overlay-table.js';
import { reveal } from './reveal.js';
import { T } from '../ui-tokens.js';
import { hotWidget, peekSection, selectLink, setAnchor } from '../svelte/state/ui.svelte.js';
import { shownPlace, tagHtml } from './widget-tag.js';
import { editorWhere } from '../lib/editor-name.js';
import { HEADER } from '../../render/content/files.js';
import { HEADER_ITEM_IDS, headerIdOf, headerItemElOf, headerItemOf, headerItemWidget, headerOpen, layerOf } from './header-menu.js';

const PHONE_W = PHONE_MAX;
const HANDLES = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];
const TAG_ROOM = 24;

const STYLE = `
:host {
  all: initial;
}
.layer { position: absolute; left: 0; top: 0; width: 0; height: 0; pointer-events: none; font: 500 ${T.fsXs}/1 ${T.font}; }
.grid { position: absolute; box-sizing: border-box; }
.cells { position: absolute; background-image: linear-gradient(to right, rgb(255 255 255 / .12) 1px, transparent 1px), linear-gradient(to bottom, rgb(255 255 255 / .12) 1px, transparent 1px), linear-gradient(to right, rgb(255 255 255 / .06) 1px, transparent 1px), linear-gradient(to bottom, rgb(255 255 255 / .06) 1px, transparent 1px); box-shadow: inset -1px -1px 0 rgb(255 255 255 / .12); }
.box { position: absolute; box-sizing: border-box; border-radius: ${T.radiusXs}; }
.marquee { position: absolute; box-sizing: border-box; border: 1px solid ${T.accent}; background: rgb(${T.accentRgb} / .12); }
.block { position: absolute; background: rgb(0 0 0 / .5); pointer-events: auto; cursor: not-allowed; }
.hover { border: 1px dashed ${T.white}; opacity: .7; }
.peek { border-radius: 0; border: 1px solid ${T.peekLine}; }
.peek .tag { position: absolute; left: -1px; bottom: 100%; margin-bottom: 4px; padding: 4px 8px; border-radius: ${T.radiusSm}; background: rgb(255 255 255 / .9); color: ${T.black}; white-space: nowrap; }
.peek.is-inside .tag { left: 4px; top: 4px; bottom: auto; margin: 0; }
.sel { border: 2px solid ${T.accent}; }
.sel.is-dragging { background: ${T.accent}; background: rgb(${T.accentRgb} / .08); }
.label { display: none; position: absolute; right: 0; bottom: 100%; margin-bottom: 8px; padding: 4px 8px; border-radius: ${T.radiusSm}; background: ${T.accent}; color: ${T.black}; font: 500 12px/1 ${T.font}; white-space: nowrap; }
/* the header's menu has no widget toolbar: its tag shows here, below the box (the header is the page's top) */
.sel.is-bare .label { display: block; bottom: auto; top: 100%; margin: 8px 0 0; }
.label .auto { display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 16px; margin: -4px 4px -4px -4px; vertical-align: middle; border-radius: ${T.radiusXs}; color: color-mix(in srgb, ${T.black} 45%, ${T.accent}); pointer-events: auto; cursor: pointer; }
.label .auto svg { position: static; width: 8px; height: 12px; fill: currentColor; }
.label .auto:hover { background: rgb(0 0 0 / .14); color: ${T.black}; }
.label .auto.is-on { background: ${T.black}; color: ${T.accent}; }
.label .ch { margin: 0 -4px; padding: 0 4px; border-radius: ${T.radiusXs}; background: ${T.black}; color: ${T.accent}; font-weight: inherit; }
.handle { position: absolute; width: 12px; height: 12px; translate: -50% -50%; box-sizing: border-box; border: 2px solid ${T.accent}; border-radius: ${T.radiusXs}; background: ${T.black}; pointer-events: auto; }
.handle[data-h='n'], .handle[data-h='s'] { left: 50%; cursor: ns-resize; }
.handle[data-h='e'], .handle[data-h='w'] { top: 50%; cursor: ew-resize; }
.handle[data-h='n'], .handle[data-h='ne'], .handle[data-h='nw'] { top: 0; }
.handle[data-h='s'], .handle[data-h='se'], .handle[data-h='sw'] { top: 100%; }
.handle[data-h='w'], .handle[data-h='nw'], .handle[data-h='sw'] { left: 0; }
.handle[data-h='e'], .handle[data-h='ne'], .handle[data-h='se'] { left: 100%; }
.handle[data-h='ne'], .handle[data-h='sw'] { cursor: nesw-resize; }
.handle[data-h='nw'], .handle[data-h='se'] { cursor: nwse-resize; }
/* the whole left / right edge resizes too (a tall widget's middle handle can be off screen) */
/* a narrow widget too: half the strip is inside, so it is at most half the widget wide */
.edge { position: absolute; top: 0; bottom: 0; width: min(12px, 50%); translate: -50% 0; pointer-events: auto; cursor: ew-resize; }
.edge[data-h='w'] { left: 0; }
.edge[data-h='e'] { left: 100%; }
/* its text edited: the frame only, so the handles and edges don't cover its words */
.sel.is-editing .handle, .sel.is-editing .edge { display: none; }
.sel.is-free.is-phone .handle:not([data-h='e']):not([data-h='w']) { display: none; }
/* Auto (its height follows its content): only its sides resize; its top or bottom edge dragged
   gives it rows (Size Rows, the toggle off) */
.sel.is-auto .handle:not([data-h='e']):not([data-h='w']) { display: none; }
/* inside its box only: a widget right under or over it (a tight stack) stays clickable there */
/* a short widget keeps a middle that moves it: a strip is at most a quarter of the widget */
.edge[data-h='n'], .edge[data-h='s'] { display: none; left: 0; right: 0; top: 0; bottom: auto; width: auto; height: min(8px, 25%); translate: 0; cursor: ns-resize; }
.edge[data-h='s'] { top: 100%; translate: 0 -100%; }
.sel.is-auto:not(.is-phone) .edge[data-h='n'], .sel.is-auto:not(.is-phone) .edge[data-h='s'] { display: block; }
/* a move (the body pressed or dragged, not a resize): handles and edges hidden in place */
.sel.is-moving .handle, .sel.is-moving .edge { visibility: hidden; pointer-events: none; }
.dot { position: absolute; left: 50%; width: 12px; height: 12px; translate: -50% -50%; box-sizing: border-box; border: 2px solid ${T.accent}; border-radius: 50%; background: ${T.black}; pointer-events: auto; }
.dot[data-dot='top'] { top: -${DOT}px; background: ${T.accent}; cursor: grab; }
.dot[data-dot='top']:hover { box-shadow: 0 0 0 4px rgb(${T.accentRgb} / .35); }
.dot[data-dot='bottom'] { top: calc(100% + ${DOT}px); cursor: default; pointer-events: none; }
.sel.is-dragging .dot, .is-linking .box .dot, .sel.is-bare .dot { display: none; }
.target { position: absolute; width: 12px; height: 12px; translate: -50% -50%; box-sizing: border-box; border: 2px solid rgb(255 255 255 / .7); border-radius: 50%; background: ${T.black}; }
.target.is-near { width: 16px; height: 16px; border-color: ${T.accent}; background: ${T.accent}; box-shadow: 0 0 0 4px rgb(${T.accentRgb} / .35); }
.tframe { position: absolute; box-sizing: border-box; border: 1px solid rgb(255 255 255 / .25); border-radius: ${T.radiusXs}; }
.tframe.is-near { border: 2px solid ${T.accent}; }
.secrow { position: absolute; height: 12px; translate: 0 -50%; pointer-events: auto; cursor: row-resize; }
.secrow::before { content: ''; position: absolute; left: 0; right: 0; top: 50%; height: 0; border-top: 2px solid rgb(255 255 255 / .75); translate: 0 -50%; box-shadow: 0 0 0 1px rgb(0 0 0 / .35); }
.secrow::after { content: ''; position: absolute; left: 50%; top: 50%; width: 36px; height: 8px; translate: -50% -50%; box-sizing: border-box; border-radius: ${T.radiusSm}; background: ${T.white}; box-shadow: 0 0 0 1px rgb(0 0 0 / .45); }
.secrow:hover::before, .secrow.is-dragging::before { border-top-color: ${T.white}; }
.secrow .count { position: absolute; left: calc(50% + 28px); bottom: 100%; margin-bottom: 4px; padding: 4px 8px; border-radius: ${T.radiusSm}; background: ${T.white}; color: ${T.black}; white-space: nowrap; }
.secrow:not(.is-dragging) .count { display: none; }
svg { position: absolute; left: 0; top: 0; overflow: visible; pointer-events: none; }
.link { fill: none; stroke: var(--color-text); stroke-width: 2; }
.link.is-sel { stroke: ${T.white}; stroke-width: 3; }
.link.is-temp { stroke-dasharray: 4 4; }
.hit { fill: none; stroke: transparent; stroke-width: 14; pointer-events: stroke; cursor: pointer; }
.gap { fill: ${T.accent}; font: 500 ${T.fsXs} ${T.font}; paint-order: stroke; stroke: ${T.black}; stroke-width: 3px; }
.joins { position: absolute; left: 0; top: 0; width: 0; height: 0; }
.join { position: absolute; height: 12px; pointer-events: auto; cursor: pointer; }
.join__bar { position: absolute; left: 0; right: 0; top: 50%; height: 4px; translate: 0 -50%; background: var(--color-text); pointer-events: none; }
.join__cap { position: absolute; top: 50%; width: 4px; height: 8px; translate: 0 -50%; background: var(--color-text); pointer-events: none; }
/* the join box starts 2px before the shared edge's end (placeJoin): at 0, the 4px tick is centred on it */
.join__cap--l { left: 0; }
.join__cap--r { right: 0; }
.detach { display: none; position: absolute; left: calc(50% + 16px); top: 50%; translate: 0 -50%; height: 24px; padding: 0 12px; border: 0; border-radius: ${T.radiusSm}; background: ${T.black}; color: ${T.accent}; font: 500 ${T.fsXs}/1 ${T.font}; pointer-events: auto; cursor: pointer; }
.join.is-near .detach { display: block; }
.detach:hover, .detach:focus-visible { background: ${T.accent}; color: ${T.black}; }
.table-grips { position: absolute; left: 0; top: 0; width: 0; height: 0; }
.table-grip { position: absolute; display: grid; place-items: center; width: 24px; height: 24px; padding: 0; border: 0; border-radius: ${T.radiusSm}; background: ${T.black}; color: ${T.white}; pointer-events: auto; cursor: grab; }
.table-grip svg { position: static; width: 12px; height: 16px; fill: currentColor; }
.table-grip[data-table-col] svg { width: 16px; height: 12px; }
.table-grip:hover { color: ${T.accent}; }
.table-grips.is-dragging .table-grip { cursor: grabbing; }
`;

export function createOverlay({
  ui,
  clicks = () => 'visitor',
  onpick,
  onopen,
  onplace,
  onlink = () => {},
  onrows = () => {},
  ontable = () => {},
  onselect = () => {},
  onsectionpick = () => {},
  ongroupmove = () => {},
  onsize = () => {},
  widgetOf: pageWidgetOf,
  secNameOf = () => '',
  draw = () => false,
  boxed = () => false,
  afterFrame = () => {},
}) {
  const S = {
    doc: null,
    win: null,
    host: null,
    root: null,
    els: {},
    drag: null,
    group: null,
    boxing: null,
    sizing: null,
    linking: null,
    hover: null,
    hoverSec: null,
    raf: 0,
    idleUntil: 0,
    anims: 0,
    frames: 0,
    due: false,
  };
  const widgetOf = (id) => (hdrOpen() ? (HEADER_ITEM_IDS.includes(id) ? headerItemWidget(id) : null) : pageWidgetOf(id));
  const IDLE = 500;
  const now = () => performance.now();
  function wake() {
    if (!S.raf && S.win && S.root) S.raf = S.win.requestAnimationFrame(frame);
  }
  // What woke the loop since its last layout: a text edit alone (typing in a Text) changes no
  // links or grids unless the edited section changes size; anything else lays them out again.
  let full = true;
  // the frames after the last wake that follow motion: only a text edit woke it, and nothing
  // else has since
  let textRun = false;
  const editingIn = (t) => !!t?.closest?.('[contenteditable]');
  const textMutation = (r) =>
    editingIn(r.target.nodeType === 1 ? r.target : r.target.parentElement);
  function kick(text = false) {
    S.idleUntil = now() + IDLE;
    if (!S.due) full = false;
    if (text !== true) full = true;
    textRun = !full;
    S.due = true;
    wake();
  }
  const kickEvent = (e) =>
    kick(['input', 'keydown', 'keyup'].includes(e.type) && editingIn(e.target));
  const inMotion = () =>
    !!(
      S.drag ||
      S.group ||
      S.boxing ||
      S.sizing ||
      S.linking ||
      S.tableDrag ||
      S.anims > 0 ||
      now() < S.idleUntil
    );
  const OWN = '#__ed-layout, .__ed-box, #__ed-style';
  const own = (n) => !!(n.nodeType === 1 ? n : n.parentElement)?.closest?.(OWN);
  const pageMutation = (r) =>
    !own(r.target) &&
    !(r.type === 'childList' && [...r.addedNodes, ...r.removedNodes].every(own)) &&
    !(r.attributeName === 'style' && !shown() && !boxed(r.target));
  const editorWin = typeof window === 'undefined' ? null : window;
  function escKeys(fn, on) {
    for (const w of new Set([S.win, editorWin]))
      w?.[on ? 'addEventListener' : 'removeEventListener']('keydown', fn, true);
  }
  let tagShown = '';
  let gridKey = '';

  const arranging = () => clicks() === 'arrange';
  const shown = () => S.doc && arranging();
  const isPhone = () => S.win.innerWidth <= PHONE_W;
  const tplOpen = () => ui.target?.kind === 'item-template';
  const hdrOpen = () => headerOpen(ui);
  const hdrSec = () => (S.doc && hdrOpen() ? layerOf(S.doc) : null);
  const boundedRows = (sec) => !!sec && sec === hdrSec();
  const WIDGET = () => (hdrOpen() ? '[data-header-item], [data-header-menu]' : tplOpen() ? '[data-tw]' : '[data-widget]');
  const tplSec = () => (S.doc && tplOpen() ? S.doc.querySelector('.sec--item') : null);
  const idOf = (el) =>
    el ? (hdrOpen() ? headerIdOf(el) : tplOpen() ? el.dataset.tw : el.dataset.widget) : undefined;
  const widgetEl = (id) => {
    if (!id || !S.doc) return null;
    if (hdrOpen()) return HEADER_ITEM_IDS.includes(id) ? headerItemElOf(S.doc, id) : null;
    if (!tplOpen()) return S.doc.querySelector(`[data-widget="${CSS.escape(id)}"]`);
    return tplSec()?.querySelector(`:scope > [data-tw="${CSS.escape(id)}"]`) || null;
  };
  const widgetAt = (t) => {
    if (hdrOpen()) {
      const item = headerItemOf(t);
      const id = headerIdOf(item);
      return item && item === headerItemElOf(S.doc, id) ? item : null;
    }
    if (!tplOpen()) return t?.closest?.('[data-widget]') || null;
    const sec = tplSec();
    let n = t?.closest?.('[data-tw]');
    while (n && n.parentElement !== sec) n = n.parentElement?.closest('[data-tw]');
    return n || null;
  };

  const hitOf = (e) => {
    const sec = tplSec();
    return sec ? templateHit(e.target, sec, e.clientX, e.clientY, widgetsIn(sec)) : e.target;
  };

  const secOf = (el) => {
    if (hdrOpen()) return el && hdrSec()?.contains(el) ? hdrSec() : null;
    if (!tplOpen()) return el?.closest('[data-sec]');
    const sec = tplSec();
    return el && sec?.contains(el) ? sec : null;
  };
  const secKey = (sec) => (hdrOpen() ? 'header' : tplOpen() ? 'item' : sec?.dataset.sec);
  const live = (sec) =>
    tplOpen() ||
    (hdrOpen() && sec === hdrSec()) ||
    (!sec.hasAttribute('data-synced') &&
      (!sec.hasAttribute('data-from') || ui.editFrom === sec.dataset.from) &&
      (!ui.editFrom || sec.dataset.from === ui.editFrom) &&
      !S.doc.querySelector('[data-header][data-ed-open]') &&
      !!sec.closest('[data-footer]') === !!S.doc.querySelector('[data-footer][data-ed-open]'));
  const secById = (id) =>
    tplOpen() || hdrOpen() ? null : S.doc.querySelector(`[data-sec="${CSS.escape(id)}"]:not([hidden])`);
  const peekAt = (sec) => peekSection(tplOpen() || hdrOpen() ? null : sec?.dataset.sec, 'preview');
  const unpeek = () => peekAt(null);
  const hotAt = (id) => hotWidget(id, 'preview');
  const widgetsIn = (sec) =>
    hdrOpen() || tplOpen()
      ? [...sec.children].filter((n) => n.matches(WIDGET()))
      : [...sec.querySelectorAll('[data-widget]')].filter((n) => secOf(n) === sec);
  const placesOf = (sec, phone) =>
    hdrOpen() || sec.classList.contains('sec--stacked')
      ? Object.fromEntries(widgetsIn(sec).map((el) => [idOf(el), shownPlace(el, S.win)]))
      : flowAreas(sec, phone, widgetOf, widgetsIn(sec), idOf);
  const linkOfEl = (el) => linkAttr(el, isPhone());

  function build() {
    const host = S.doc.createElement('div');
    host.id = '__ed-layout';
    host.style.cssText =
      `position:absolute;left:0;top:0;width:100%;height:0;overflow:hidden;pointer-events:none;z-index:${T.zOverlay};`;
    const shadow = host.attachShadow({ mode: 'open' });
    const dots = '<i class="dot" data-dot="top"></i><i class="dot" data-dot="bottom"></i>';
    resetLinks();
    shadow.innerHTML = `<style>${STYLE}</style><div class="layer"><div class="grids"></div><svg class="links" xmlns="${SVG}"></svg><div class="joins"></div><div class="box peek" hidden><span class="tag"></span></div><div class="secrow" hidden><span class="count"></span></div><div class="box hover" hidden></div><div class="box sel" hidden><span class="label"></span><i class="edge" data-h="w"></i><i class="edge" data-h="e"></i><i class="edge" data-h="n"></i><i class="edge" data-h="s"></i>${HANDLES.map((h) => `<i class="handle" data-h="${h}"></i>`).join('')}${dots}</div><div class="table-grips" hidden></div><div class="targets"></div><div class="multi"></div><div class="marquee" hidden></div><div class="blocks"></div></div>`;
    S.root = shadow.querySelector('.layer');
    S.els.grids = S.root.querySelector('.grids');
    S.els.links = S.root.querySelector('.links');
    S.els.joins = S.root.querySelector('.joins');
    S.els.hover = S.root.querySelector('.hover');
    S.els.peek = S.root.querySelector('.peek');
    S.els.tag = S.root.querySelector('.tag');
    S.els.sel = S.root.querySelector('.sel');
    S.els.label = S.root.querySelector('.label');
    S.els.targets = S.root.querySelector('.targets');
    S.els.secrow = S.root.querySelector('.secrow');
    S.els.table = S.root.querySelector('.table-grips');
    S.els.count = S.root.querySelector('.count');
    S.els.multi = S.root.querySelector('.multi');
    S.els.marquee = S.root.querySelector('.marquee');
    S.els.blocks = S.root.querySelector('.blocks');
    shadow.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      if (e.target.closest?.('.block')) return void (e.preventDefault(), e.stopPropagation());
      if (e.target.closest?.('.secrow')) return startRows(e);
      if (e.target.closest?.('.table-grip')) return startTable(e);
      if (e.target.closest?.('[data-auto]') && ui.widget && !S.drag) {
        e.preventDefault();
        e.stopPropagation();
        const el = widgetEl(ui.widget);
        if (!el) return;
        const auto = sizeOf(widgetOf(ui.widget)) === 'auto';
        const rows = shownPlace(el, S.win).rows;
        onsize(ui.widget, auto ? 'rows' : 'auto', isPhone() ? rows * 2 : rows);
        return kick();
      }
      const h = e.target.dataset?.h;
      if (h && ui.widget) return start(e, widgetEl(ui.widget), h);
      const dot = e.target.dataset?.dot;
      if (dot === 'top') {
        const el = widgetEl(ui.widget);
        if (el) startLink(e, el);
        return;
      }
      const link = e.target.dataset?.link;
      if (link) {
        e.preventDefault();
        e.stopPropagation();
        selectLink(link);
        kick();
      }
    });
    shadow.addEventListener('pointerover', (e) => {
      if (e.target.dataset?.dot !== 'top' || S.linking) return;
      const el = widgetEl(ui.widget);
      if (el) showTargets(el);
    });
    shadow.addEventListener('pointerout', (e) => {
      if (e.target.dataset?.dot === 'top' && !S.linking) S.els.targets.replaceChildren();
    });
    S.host = host;
    S.doc.body.appendChild(host);
    return host;
  }

  const place = (box, r) => {
    box.style.left = `${r.x}px`;
    box.style.top = `${r.y}px`;
    box.style.width = `${r.w}px`;
    box.style.height = `${r.h}px`;
  };

  const ctx = {
    S,
    ui,
    arranging,
    tplOpen,
    tplSec,
    live,
    isPhone,
    idOf,
    secOf,
    secKey,
    widgetEl,
    widgetsIn,
    widgetOf,
    placesOf,
    linkOfEl,
    boundedRows,
    place,
    noSelect,
    kick,
    escKeys,
    onpick,
    onplace,
    onrows,
    ontable,
    onlink,
    onselect,
    onsectionpick,
    ongroupmove,
  };
  const { customOf, startRows } = Object.assign(ctx, createOverlayRows(ctx));
  const { drawTable, startTable } = Object.assign(ctx, createOverlayTable(ctx));
  const { start } = Object.assign(ctx, createOverlayDrag(ctx));
  const { startGroup, nudge, startBox } = Object.assign(ctx, createOverlaySelect(ctx));
  const { drawLinks, resetLinks, startLink, showTargets, deleteLink } = Object.assign(
    ctx,
    createOverlayLinks(ctx),
  );

  function drawGrids() {
    const sec = arranging()
      ? S.drag?.sec ||
        S.group?.sec ||
        S.boxing?.sec ||
        secOf(widgetEl(selectedIds(ui)[0])) ||
        (ui.section && secById(ui.section))
      : null;
    const secs = sec && !sec.hidden ? [sec] : [];
    const info = secs.map((sec) => {
      const cs = S.win.getComputedStyle(sec);
      return { sec, cs, r: rectOf(sec, S.win) };
    });
    const key = info
      .map(({ sec, cs, r }) =>
        [secKey(sec), r.x, r.y, r.w, r.h, cs.gridTemplateColumns, cs.gridTemplateRows].join(),
      )
      .join('|');
    if (`${secs.length}:${key}` === gridKey) return;
    gridKey = `${secs.length}:${key}`;
    S.els.grids.replaceChildren(
      ...info.map(({ cs, r }) => {
        const g = S.doc.createElement('div');
        g.className = 'grid';
        place(g, r);
        const t = tracksOf(cs, r);
        const cell = t.cols[0] || 8;
        const c = S.doc.createElement('div');
        c.className = 'cells';
        place(c, t);
        c.style.backgroundSize = `${cell * 5}px ${cell * 5}px, ${cell * 5}px ${cell * 5}px, ${cell}px ${cell}px, ${cell}px ${cell}px`;
        g.append(c);
        return g;
      }),
    );
  }

  function drawPeek(sec) {
    S.els.peek.hidden = !sec;
    if (!sec) return;
    const r = rectOf(sec, S.win);
    place(S.els.peek, r);
    S.els.peek.classList.toggle('is-inside', r.y - S.win.scrollY < TAG_ROOM);
    const name = secNameOf(sec.dataset.sec);
    S.els.tag.hidden = !name;
    if (S.els.tag.textContent !== name) S.els.tag.textContent = name;
  }

  function frame() {
    S.raf = 0;
    if (!S.root?.isConnected) return;
    const more = draw();
    if (S.due) layout();
    afterFrame();
    if (more || S.due || (clicks() !== 'visitor' && inMotion()))
      S.raf = S.win.requestAnimationFrame(frame);
  }

  function clipHost() {
    if (!S.host || !S.win) return;
    let bottom = S.win.innerHeight;
    for (const el of S.doc.body.children) {
      if (el === S.host || el.id === '__ed-style' || el.classList?.contains('__ed-box')) continue;
      const r = el.getBoundingClientRect();
      if (r.width || r.height) bottom = Math.max(bottom, r.bottom + S.win.scrollY);
    }
    const h = `${Math.ceil(bottom)}px`;
    if (S.host.style.height !== h) S.host.style.height = h;
  }

  // the selected widget's section box as links and grids were last drawn for it: a text edit
  // that changes it (an Auto Text growing) moves what is below, so links and grids follow
  let laidOut = '';
  const sectionShape = () => {
    const sec = secOf(widgetEl(ui.widget));
    if (!sec) return '';
    const r = rectOf(sec, S.win);
    return `${secKey(sec)}:${r.x},${r.y},${r.w},${r.h}`;
  };

  function layout() {
    clipHost();
    const busy = S.drag || S.group || S.boxing || S.sizing || S.linking || S.tableDrag || S.anims > 0;
    const textOnly = textRun && !busy;
    full = true;
    const shape = textOnly ? sectionShape() : '';
    if (!textOnly || shape !== laidOut) {
      drawGrids();
      drawLinks();
      laidOut = textOnly ? shape : sectionShape();
    }
    const arrange = arranging();
    S.root.classList.toggle('is-linking', !!S.linking);
    const sel = arrange ? widgetEl(ui.widget) : null;
    S.els.sel.hidden = !sel;
    if (sel) {
      place(S.els.sel, boxOf(sel, S.win));
      const widget = widgetOf(ui.widget);
      S.els.sel.classList.toggle('is-free', sizeOf(widget) !== 'rows');
      S.els.sel.classList.toggle('is-phone', isPhone());
      const dragging = S.drag?.id === ui.widget && S.drag.pos;
      const auto =
        sizeOf(widget) === 'auto' &&
        !(dragging && /[ns]/.test(S.drag.h) && S.drag.pos.rows !== S.drag.from.rows);
      S.els.sel.classList.toggle('is-auto', auto);
      S.els.sel.classList.toggle('is-bare', hdrOpen());
      S.els.sel.classList.toggle('is-editing', !!sel.querySelector('[contenteditable]'));
      const label = tagHtml(
        dragging ? S.drag.pos : shownPlace(sel, S.win),
        dragging ? S.drag.from : null,
        auto,
        !hdrOpen(),
        hdrOpen() ? editorWhere(HEADER, '/menu/0') : '',
      );
      if (label !== tagShown) S.els.label.innerHTML = tagShown = label;
    }
    const peekId =
      ui.hot?.from === 'panel'
        ? null
        : ui.peek?.from === 'panel'
          ? ui.peek.id
          : !ui.widget && !ui.section && ui.selSection;
    const p = (arrange || ui.peek?.from === 'panel') && !S.drag && peekId ? secById(peekId) : null;
    drawPeek(p);
    const rs =
      arrange && !S.drag && !S.linking
        ? S.sizing?.sec || customOf(S.hoverSec) || customOf(secOf(sel))
        : null;
    S.els.secrow.hidden = !rs;
    if (rs) {
      const r = rectOf(rs, S.win);
      place(S.els.secrow, { x: r.x, y: r.y + r.h, w: r.w, h: 12 });
      S.els.secrow.classList.toggle('is-dragging', !!S.sizing);
      if (S.sizing)
        S.els.count.textContent = `${S.sizing.phone ? 'phone · ' : ''}${S.sizing.rows} rows`;
    }
    drawMulti(arrange);
    drawTable();
    drawBlocks(arrange);
    S.els.marquee.hidden = !S.boxing?.box;
    if (S.boxing?.box) place(S.els.marquee, S.boxing.box);
    const hov = S.hover || (ui.hot?.from === 'panel' ? widgetEl(ui.hot.id) : null);
    const h =
      arrange && hov !== sel && !S.drag && !S.group && !S.boxing && !ui.multi.includes(idOf(hov))
        ? hov
        : null;
    S.els.hover.hidden = !h;
    if (h) {
      place(S.els.hover, boxOf(h, S.win));
    }
    S.frames++;
    S.due = !!shown() && inMotion();
  }

  function drawMulti(arrange) {
    const els2 = arrange ? ui.multi.map(widgetEl).filter((n) => n && !n.hidden) : [];
    const boxes = S.els.multi.children;
    while (boxes.length > els2.length) boxes[boxes.length - 1].remove();
    while (boxes.length < els2.length) S.els.multi.append(S.doc.createElement('div'));
    const rs = els2.map((n) => boxOf(n, S.win));
    rs.forEach((r, i) => {
      boxes[i].className = `box sel${S.group ? ' is-dragging' : ''}`;
      place(boxes[i], r);
    });
  }

  function drawBlocks(arrange) {
    const ids = selectedIds(ui);
    const sec =
      arrange && ui.mod && ids.length && !S.drag && !S.group ? secOf(widgetEl(ids[0])) : null;
    const others =
      sec && !tplOpen()
        ? [...S.doc.querySelectorAll('[data-sec]:not([hidden])')].filter(
            (s) =>
              s !== sec && live(s) && !s.parentElement.closest('[data-sec]') && !s.contains(sec),
          )
        : [];
    const blocks = S.els.blocks.children;
    while (blocks.length > others.length) blocks[blocks.length - 1].remove();
    while (blocks.length < others.length) S.els.blocks.append(S.doc.createElement('div'));
    others.forEach((s, i) => {
      blocks[i].className = 'block';
      place(blocks[i], rectOf(s, S.win));
    });
  }

  const secIdOf = (id) => secKey(secOf(widgetEl(id)));

  const stopSelect = (e) => e.preventDefault();
  let savedSelect = null;
  function noSelect(on) {
    const st = S.doc.documentElement.style;
    if (on) {
      savedSelect ??= [st.userSelect, st.webkitUserSelect];
      st.userSelect = st.webkitUserSelect = 'none';
      if (!S.doc.activeElement?.isContentEditable) S.win.getSelection()?.removeAllRanges();
      S.doc.addEventListener('selectstart', stopSelect, true);
    } else if (savedSelect) {
      [st.userSelect, st.webkitUserSelect] = savedSelect;
      savedSelect = null;
      S.doc.removeEventListener('selectstart', stopSelect, true);
    }
  }

  const editing = (t) => !!t.closest?.('[contenteditable]');
  function selectedUnder(e, mod) {
    if (mod || !ui.widget || ui.multi.length > 1) return null;
    const el = widgetEl(ui.widget);
    if (!el?.isConnected || el.hidden) return null;
    if (hdrOpen() && !el.contains(hitOf(e))) return null;
    const r = el.getBoundingClientRect();
    const inside =
      e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    return inside ? el : null;
  }
  function onpointerdown(e) {
    if (e.target.id === '__ed-layout') return;
    if (!arranging() || e.button !== 0 || e.altKey || editing(e.target)) return;
    selectLink(null);
    const hit = hitOf(e);
    const mod = e.ctrlKey || e.metaKey;
    const ids = selectedIds(ui);
    const top = widgetAt(hit);
    const el = selectedUnder(e, mod) || top;
    if (!el) {
      const sec = secOf(hit);
      if (sec && live(sec) && widgetsIn(sec).length) {
        if (mod && ids.length && secIdOf(ids[0]) !== secKey(sec))
          return void (e.preventDefault(), e.stopPropagation());
        return startBox(e, sec, mod ? ids : []);
      }
      if (sec && live(sec) && !tplOpen()) return void onsectionpick(sec.dataset.sec);
      return void ((ui.widget || ui.section || ui.selSection || ui.multi.length) && onpick(null));
    }
    const id = idOf(el);
    if (mod) {
      e.preventDefault();
      e.stopPropagation();
      const next = toggle(ids, id, secIdOf);
      if (!next) return;
      if (S.doc.activeElement?.isContentEditable) S.doc.activeElement.blur();
      setAnchor(id);
      onselect(next);
      return;
    }
    if (S.doc.activeElement?.isContentEditable) S.doc.activeElement.blur();
    if (ui.multi.length > 1 && ui.multi.includes(id)) return startGroup(e, ui.multi, el);
    setAnchor(id);
    onpick(id);
    start(e, el);
    if (S.drag && top && top !== el) S.drag.click = idOf(top);
  }
  function ondblclick(e) {
    if (!arranging() || e.button !== 0 || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (editing(e.target)) return;
    const id = idOf(widgetAt(hitOf(e)));
    if (id) onopen?.(id);
  }
  const swallow = (e) => {
    if (!arranging() || e.altKey || editing(e.target)) return;
    if (hitOf(e).closest?.(WIDGET())) {
      e.preventDefault();
      e.stopPropagation();
    }
  };
  function onpointermove(e) {
    if (tplOpen() && arranging() && e.target.id !== '__ed-layout' && widgetAt(hitOf(e)) !== S.hover)
      onpointerover(e);
  }
  function onpointerleave() {
    S.hover = null;
    unpeek();
    hotAt(null);
  }
  function onpointerover(e) {
    if (e.target.id === '__ed-layout') return;
    const hit = hitOf(e);
    S.hover = arranging() ? widgetAt(hit) : null;
    hotAt(idOf(S.hover));
    S.hoverSec = arranging() ? secOf(hit) || null : null;
    if (e.target.id !== '__ed-layout') peekAt(arranging() ? secOf(e.target) : null);
  }

  return {
    attach(siteWin) {
      S.raf = 0;
      S.due = false;
      S.win = siteWin;
      S.doc = siteWin.document;
      gridKey = '';
      build();
      S.anims = 0;
      const opts = { capture: true, passive: true };
      for (const t of [
        'pointerdown',
        'pointerup',
        'pointermove',
        'pointerover',
        'pointerout',
        'keydown',
        'keyup',
        'wheel',
        'input',
      ])
        S.doc.addEventListener(t, kickEvent, opts);
      S.win.addEventListener('scroll', kick, opts);
      S.win.addEventListener('resize', kick, opts);
      // an endless one (a pulse) is followed by neither: the loop would never idle
      const endless = (e) =>
        e.type.startsWith('animation') &&
        /infinite/.test(S.win.getComputedStyle(e.target).animationIterationCount);
      for (const t of ['transitionrun', 'animationstart'])
        S.doc.addEventListener(t, (e) => own(e.target) || (endless(e) || S.anims++, kick()), opts);
      for (const t of ['transitionend', 'transitioncancel', 'animationend', 'animationcancel'])
        S.doc.addEventListener(
          t,
          (e) => own(e.target) || (endless(e) || (S.anims = Math.max(0, S.anims - 1)), kick()),
          opts,
        );
      new S.win.MutationObserver((rs) => {
        const page = rs.filter(pageMutation);
        if (page.length) kick(page.every(textMutation));
      }).observe(
        S.doc.documentElement,
        {
          subtree: true,
          childList: true,
          attributes: true,
          characterData: true,
        },
      );
      new S.win.ResizeObserver(kick).observe(S.doc.documentElement);
      this.refresh();
    },
    reveal(id) {
      reveal(S.doc && widgetEl(id), { when: 'part' });
    },
    refresh() {
      if (!S.doc || !S.root) return;
      gridKey = '';
      if (!shown()) S.els.grids.replaceChildren();
      kick();
    },
    deleteLink,
    kick,
    wake,
    get frames() {
      return S.frames;
    },
    nudge,
    pointer: {
      down: onpointerdown,
      dblclick: ondblclick,
      swallow,
      over: onpointerover,
      move: onpointermove,
      leave: onpointerleave,
    },
  };
}
