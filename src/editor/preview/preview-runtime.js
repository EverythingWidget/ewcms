import { withDraft } from '../lib/source.js';
import { HEADER_MENU } from '../overlay/header-menu.js';
import { EDIT_PARAM } from '../lib/editor-url.js';
import { splitEdit, words } from '../../render/helpers.js';
import { ANIMATIONS } from '../../render/content/files.js';
import { settingAt } from './widget-fields.js';
import { imageSrcset, imageUrl } from '../svelte/state/media.svelte.js';
import { T } from '../ui-tokens.js';
import { reveal } from '../overlay/reveal.js';
import { createEdit } from './preview-edit.js';

const INJECTED_CSS = `
/* a short page and a long one keep the same width when the bar appears (editor only) */
html { scrollbar-width: thin; scrollbar-color: rgb(255 255 255 / .2) transparent; scrollbar-gutter: stable; }
html::-webkit-scrollbar { width: 8px; height: 8px; }
html::-webkit-scrollbar-track, html::-webkit-scrollbar-corner { background: transparent; }
html::-webkit-scrollbar-thumb { border: 2px solid transparent; border-radius: 999px; background: rgb(255 255 255 / .2) padding-box; }
html.__ed-arrange [data-edit], html.__ed-arrange [data-bound] { outline-offset: 3px; border-radius: ${T.radiusXs}; pointer-events: auto; }
html.__ed-arrange [data-edit]:hover { outline: 1px dashed rgb(255 255 255 / .5); }
html.__ed-arrange [data-bound]:hover { outline: 1px dotted rgb(255 255 255 / .5); }
html.__ed-arrange [data-edit-inline][contenteditable] { outline: 1.5px solid ${T.accent}; caret-color: ${T.accent}; cursor: text !important; }
html.__ed-arrange [data-edit-inline].__ed-invalid { outline-color: ${T.error} !important; }
html.__ed-arrange [data-widget], html.__ed-arrange [data-widget] *:not([contenteditable], [contenteditable] *) { cursor: default !important; }
[data-bound-missing] { opacity: .4; }
/* a Text widget with no text: its placeholder, drawn while the line is empty (not stored, never on the site) */
[data-placeholder]:has(> br:only-child)::before { content: attr(data-placeholder); color: ${T.placeholder}; pointer-events: none; }
html.__ed-arrange :is([data-header], [data-footer]):not([data-ed-open]) *, html.__ed-arrange:has([data-ed-open]) [data-router-view] * { pointer-events: none !important; }
html.__ed-arrange :is([data-header], [data-footer]):not([data-ed-open]) { pointer-events: none; }
html.__ed-arrange :is([data-header], [data-footer])[data-ed-open]::after { content: ""; position: absolute; inset: 0; pointer-events: none; z-index: ${T.zOverlay}; box-shadow: inset 0 0 0 1px ${T.black}, inset 0 0 0 3px ${T.white}; }
html.__ed-arrange [data-footer]:not(:has([data-sec])) { min-height: 96px; }
/* a press on a widget's link or button only picks the widget: the press misses it (no :active, :hover or focus look), the widget gets it; Alt+click still clicks through (__ed-alt); a clickable template item's widgets: overlay.js finds them by position */
/* a link saved as the editor's own preview address: marked, a click asks for it again */
html.__ed-arrange a:is([href*="?draft="], [href*="&draft="], [data-ts-link*="draft="]) { text-decoration: underline wavy ${T.error} !important; text-decoration-thickness: 1.5px !important; text-underline-offset: 3px; }
html.__ed-arrange:not(.__ed-alt) [data-widget] :is(a, button, [role="button"], summary, label):not([data-anim], [data-table-add], [data-table-row], [data-table-col], :has([data-anim], [contenteditable]), [contenteditable] *) { pointer-events: none; }
.__ed-box { position: fixed; z-index: ${T.zOverlayBox}; pointer-events: none; border-radius: ${T.radiusSm}; opacity: 0; transition: opacity ${T.durFast}; left: 0; top: 0; }
.__ed-box.is-on { opacity: 1; }
.__ed-box--hover { border: 1px dashed rgb(255 255 255 / .6); }
.__ed-box--sel { border: 1.5px solid ${T.accent}; box-shadow: 0 0 0 4px color-mix(in srgb, ${T.accent} 14%, transparent), inset 0 0 0 9999px color-mix(in srgb, ${T.accent} 4%, transparent); }
.__ed-box span { position: absolute; left: -1.5px; bottom: 100%; margin-bottom: 4px; font: 500 ${T.fsXs}/1 ${T.font}; letter-spacing: .04em; padding: 4px 8px; border-radius: ${T.radiusSm}; white-space: nowrap; }
.__ed-box--hover span { background: ${T.black}; color: ${T.white}; border: 1px solid rgb(255 255 255 / .2); }
.__ed-box--sel span { background: ${T.accent}; color: ${T.onAccent}; }
.__ed-box.is-low span { bottom: auto; top: 100%; margin: 4px 0 0; }
html.__ed-tb-above .__ed-box--sel:not(.is-low) span, html.__ed-tb-below .__ed-box--sel.is-low span { visibility: hidden; }
html.__ed-arrange .ts__chip { border-radius: ${T.radiusXs}; background: rgb(${T.chipRgb} / .16); box-shadow: inset 0 0 0 1px rgb(${T.chipRgb} / .45); color: inherit; }
html.__ed-arrange [contenteditable] .ts__chip { color: rgb(${T.chipRgb}); user-select: all; cursor: default; }
html.__ed-arrange .ts__chip[data-unknown] { background: rgb(${T.warningRgb} / .16); box-shadow: inset 0 0 0 1px rgb(${T.warningRgb} / .6); }
html.__ed-arrange [contenteditable] .ts__chip[data-unknown] { color: rgb(${T.warningRgb}); }
[data-no-value] { position: relative; overflow: clip; }
[data-no-value] > * { opacity: .4; }
/* tag + names hint as one compact corner chip INSIDE the widget's own box: no layout shift, no
   overlap of the widgets around it; clipped to the box (a one-line label fits it), cut with …. */
[data-no-value]::before {
  content: attr(data-missing-tag) " · " attr(data-no-value);
  position: absolute; top: 0; left: 0; z-index: 2;
  max-width: 100%; max-height: 100%; box-sizing: border-box; overflow: hidden;
  padding: 0 4px; border-radius: ${T.radiusXs};
  background: rgb(0 0 0 / .82); box-shadow: inset 0 0 0 1px rgb(255 255 255 / .25);
  color: ${T.white}; font: ${T.fsXs}/16px ${T.font}; letter-spacing: .04em; text-align: left;
  white-space: nowrap; text-overflow: ellipsis; pointer-events: none;
}
html.__ed-arrange [data-edit-inline][data-edit-type="rich"][contenteditable] { outline-offset: 6px; }
html.__ed-arrange [data-edit-inline][data-edit-type="rich"][contenteditable] a { cursor: text !important; }
html.__ed-arrange [data-widget] .table__chrome { display: grid; gap: 4px; margin-bottom: 8px; }
html.__ed-arrange [data-widget] .table__cols, html.__ed-arrange [data-widget] .table__rows { display: flex; gap: 4px; align-items: center; }
html.__ed-arrange [data-widget] .table__grip, html.__ed-arrange [data-widget] .table__add { pointer-events: auto !important; cursor: grab !important; border: 0; background: rgb(255 255 255 / .12); color: inherit; }
html.__ed-arrange [data-widget] .table__grip span { display: block; width: 12px; height: 16px; background: radial-gradient(circle, currentcolor 1.2px, transparent 1.3px) 0 0 / 5px 5px; }
html.__ed-arrange [data-widget] .table__add { cursor: pointer !important; padding: 4px 8px; }
html.__ed-arrange :is([data-widget], ${HEADER_MENU}) :is([data-edit], [data-bound]):not(.__ed-invalid) { outline: none !important; }
`;

const escText = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function createBridge({
  store,
  labelFor,
  picked = () => null,
  hovered = () => null,
  clicks = () => 'visitor',
  wake = () => {},
}) {
  const handlers = {
    connect: [],
    navigate: [],
    reload: [],
    pick: [],
    hover: [],
    key: [],
    textPick: [],
    part: [],
    rich: [],
    richDone: [],
    richLink: [],
  };
  const emit = (name, ...args) => handlers[name].forEach((fn) => fn(...args));
  let iframe = null;
  let api = null;
  let win = null;
  let doc = null;
  let boxes = null;
  const written = new WeakMap();
  const frameFns = new Set();
  let applied = new WeakMap();
  let restore = null;
  let still = false;
  const edit = createEdit({
    store,
    emit,
    clicks,
    reveal: (el) => bridge.reveal(el),
    markApplied: (el, value) => applied.set(el, value),
    beforeEdit: () => bridge.settle(),
  });
  function thaw() {
    if (!api || !still) return;
    still = false;
    api.unfreeze();
  }

  const bridge = {
    drawBoxes: () => drawBoxes(),
    onFrame(fn) {
      frameFns.add(fn);
      wake();
      return () => frameFns.delete(fn);
    },
    framed() {
      for (const fn of frameFns) fn();
    },
    boxed: (node) => [picked()?.el, hovered()].some((el) => el && node.contains?.(el)),
    get api() {
      return api;
    },
    get doc() {
      return doc;
    },
    on(name, fn) {
      handlers[name].push(fn);
    },
    path: () => (win ? win.location.pathname : null),

    attach(el) {
      iframe = el;
      iframe.addEventListener('load', () => {
        try {
          const cw = iframe.contentWindow;
          const { pathname, search } = cw?.location || {};
          if (cw && new URLSearchParams(search).has(EDIT_PARAM)) iframe.src = withDraft(pathname);
          else if (cw && pathname.startsWith('/sandbox/')) iframe.src = withDraft('/');
        } catch {
          /* cross-origin or frame not ready */
        }
      });
    },

    load(path) {
      iframe.src = withDraft(path);
    },
    reload() {
      if (!api) {
        iframe.contentWindow?.location.reload();
        return;
      }
      const y = api.scrollTop();
      const view = doc.querySelector('[data-router-view]');
      const cur = picked();
      const sel = cur && {
        kind: cur.kind,
        edit: cur.el.dataset.edit ?? cur.el.dataset.bound,
        anim: [...view.querySelectorAll('[data-anim]')].indexOf(cur.el),
        widget: cur.el.dataset.widget,
      };
      restore = () => {
        api.scrollTop(y);
        if (!sel) return;
        const el = sel.edit
          ? doc.querySelector(
              `[data-edit="${CSS.escape(sel.edit)}"], [data-bound="${CSS.escape(sel.edit)}"]`,
            )
          : sel.widget
            ? doc.querySelector(`[data-widget="${CSS.escape(sel.widget)}"]`)
            : doc.querySelectorAll('[data-router-view] [data-anim]')[sel.anim];
        if (el) emit('pick', el, sel.kind, { quiet: true });
      };
      emit('reload');
      win.location.reload();
      api = win = null;
      edit.lost();
    },
    navigate(path) {
      if (api && win.location.pathname !== path) api.navigate(path);
      else if (!api) iframe.src = withDraft(path);
    },

    clicksChanged() {
      if (!doc) return;
      doc.documentElement.classList.toggle('__ed-arrange', clicks() === 'arrange');
      const arrange = clicks() === 'arrange';
      if (api && arrange !== still) {
        still = arrange;
        if (arrange) api.freeze();
        else api.unfreeze();
      }
      if (clicks() !== 'arrange') edit.endEdits();
      wake();
    },

    settle() {
      if (!api || !doc || still || clicks() !== 'arrange') return false;
      still = true;
      api.freeze();
      wake();
      return true;
    },

    editFields() {
      if (!doc) return [];
      const seen = new Map();
      for (const el of doc.querySelectorAll('[data-edit]')) {
        const edit = el.dataset.edit;
        if (!seen.has(edit))
          seen.set(edit, {
            edit,
            ...splitEdit(edit),
            type: el.dataset.editType || 'text',
            els: [],
          });
        seen.get(edit).els.push(el);
      }
      return [...seen.values()];
    },

    animElements() {
      if (!doc) return [];
      return [
        ...doc.querySelectorAll(
          '[data-router-view] [data-anim], #portal [data-anim], [data-footer] [data-anim]',
        ),
      ].map((el) => ({
        el,
        id: el.dataset.anim,
        key: el.dataset.animKey,
      }));
    },

    applyTexts({ force = false, skip = null, plain = false } = {}) {
      if (!doc) return;
      const pending = [];
      for (const el of doc.querySelectorAll('[data-edit]')) {
        const { file, ptr } = splitEdit(el.dataset.edit);
        const value = store.get(file, ptr);
        if (value === undefined || value === null) continue;
        if (el.dataset.editType === 'rich') continue;
        if (el === skip) {
          applied.set(el, value);
          continue;
        }
        if (!force && (el === doc.activeElement || applied.get(el) === value)) continue;
        pending.push([el, value]);
      }
      bridge.applyCurtain();

      if (!pending.length) return;
      const run = () => {
        for (const [el, value] of pending) writeText(el, value);
      };
      if (!plain && !still && api) {
        api.freeze();
        run();
        api.unfreeze();
      } else run();
    },

    applyCurtain() {
      const view = doc?.querySelector('[data-router-view]');
      if (!view?.dataset.curtainEdit) return;
      const { file, ptr } = splitEdit(view.dataset.curtainEdit);
      const value = store.get(file, ptr);
      if (value !== undefined && value !== null) view.setAttribute('data-curtain', String(value));
    },

    patchText(el, value) {
      writeText(el, value);
    },

    updateAnimations(cfg, { replay = true } = {}) {
      if (!api) return;
      api.setAnimations(cfg);
      if (replay && clicks() !== 'arrange') bridge.replay(null, { scroll: false });
    },

    replayOne(el) {
      if (!api || !el) return;
      thaw();
      reveal(el, { when: 'play', smooth: false });
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (!api?.replay(el)) api?.remount();
        }),
      );
    },

    replay(el, { scroll = true } = {}) {
      if (!api) return;
      thaw();
      if (el && scroll) reveal(el, { when: 'play', smooth: false });
      requestAnimationFrame(() => requestAnimationFrame(() => api?.remount()));
    },

    scrubTo(el, p) {
      if (!api) return;
      thaw();
      const { start, end, max } = api.scrollRange(el);
      api.scrollTop(Math.max(0, Math.min(max, start + (end - start) * p)));
    },
    scrubProgress(el) {
      if (!api) return 0;
      const { start, end } = api.scrollRange(el);
      return end > start ? Math.max(0, Math.min(1, (api.scrollTop() - start) / (end - start))) : 0;
    },

    reveal(el) {
      if (el && api) reveal(el);
    },
    toolbarSide(side) {
      const root = doc?.documentElement;
      if (!root) return;
      root.classList.toggle('__ed-tb-above', side === 'above');
      root.classList.toggle('__ed-tb-below', side === 'below');
    },
    get rich() {
      return edit.rich;
    },
    get richEditing() {
      return edit.richEditing;
    },
    endRich: edit.endRich,
    releaseRich: edit.releaseRich,
    richApply: edit.richApply,
    selectLink: edit.selectLink,
    holdRich: edit.holdRich,
    editWidget: edit.editWidget,
    edit,
    emit,
    focusEdit(ref) {
      const el = doc?.querySelector(
        `[data-edit="${CSS.escape(ref)}"], [data-bound="${CSS.escape(ref)}"]`,
      );
      if (!el) return;
      bridge.reveal(el);
      emit('pick', el, 'text');
    },
  };

  function writeText(el, value) {
    applied.set(el, value);
    if (el.dataset.editType === 'image') {
      const url = imageUrl(value);
      if (el.getAttribute('src') !== url) {
        const srcset = imageSrcset(value);
        if (srcset) el.srcset = srcset;
        else el.removeAttribute('srcset');
        el.src = url;
      }
    } else if (el.dataset.editType === 'multiline') {
      const html = escText(value).replace(/\r?\n/g, '<br>');
      if (el.innerHTML !== html) el.innerHTML = html;
    } else if (el.dataset.editType === 'words') {
      const html = words(value);
      if (el.innerHTML !== html) el.innerHTML = html;
    } else if (el.textContent !== String(value)) el.textContent = String(value);
    settingAt(store, el.dataset.edit)?.inPlace?.after?.(el, value);
  }

  function boxLabel(el, kind) {
    if (kind === 'text') {
      const edit = el.dataset.edit ?? el.dataset.bound;
      const label = labelFor?.(splitEdit(edit)) || edit;
      return el.dataset.bound ? `${label} · a property` : label;
    }
    if (el.dataset.anim === undefined) {
      const type = [...el.classList].find((c) => c.startsWith('wgt--'))?.slice(5) || 'widget';
      return `${type} · ${el.dataset.motion || 'no motion'}`;
    }
    return `${el.dataset.anim} · ${api?.resolve(el.dataset.anim, el)?.animation || '?'}`;
  }

  function placeBox(box, el, kind) {
    const r = el?.isConnected ? el.getBoundingClientRect() : null;
    const on = !!r && (r.width > 0 || r.height > 0) && clicks() !== 'visitor';
    let changed = box.classList.contains('is-on') !== on;
    box.classList.toggle('is-on', on);
    if (!on) return changed;
    // (compared with what was written, not read back: the browser rounds what it serializes)
    const was = written.get(box) || {};
    written.set(box, was);
    const set = (k, v) => was[k] !== v && ((box.style[k] = was[k] = v), (changed = true));
    set('transform', `translate(${r.left - 4}px, ${r.top - 4}px)`);
    set('width', `${r.width + 8}px`);
    set('height', `${r.height + 8}px`);
    if (box.classList.contains('is-low') !== r.top < 30) {
      box.classList.toggle('is-low', r.top < 30);
      changed = true;
    }
    const label = boxLabel(el, kind);
    if (box.firstChild.textContent !== label) box.firstChild.textContent = label;
    return changed;
  }

  function drawBoxes() {
    if (!boxes?.hover.isConnected) return false;
    const selected = picked();
    const hoverEl = hovered();
    const sameAsSel = selected && hoverEl === selected.el;
    const boxTarget = (el) =>
      clicks() === 'arrange' &&
      el?.closest?.(`[data-widget], ${HEADER_MENU}`)
        ? null
        : el;
    const a = placeBox(boxes.hover, sameAsSel ? null : hoverEl, 'anim');
    const b = placeBox(boxes.sel, boxTarget(selected?.el), selected?.kind);
    return a || b;
  }

  function attachListeners() {
    const style = doc.createElement('style');
    style.id = '__ed-style';
    style.textContent = INJECTED_CSS;
    doc.head.append(style);
    const mk = (cls) => {
      const b = doc.createElement('div');
      b.className = `__ed-box ${cls}`;
      b.append(doc.createElement('span'));
      doc.documentElement.append(b);
      return b;
    };
    boxes = { hover: mk('__ed-box--hover'), sel: mk('__ed-box--sel') };
    edit.attach();
  }

  window.__siteEditor = {
    connect(siteApi, siteWin) {
      api = siteApi;
      win = siteWin;
      applied = new WeakMap();
      doc = siteWin.document;
      edit.connect(doc, win);
      boxes = null;
      api.setAnimations(store.current[ANIMATIONS]);
      still = clicks() === 'arrange';
      if (still) api.freeze();
      api.hooks.beforeMount.add(() => bridge.applyTexts({ force: true, plain: true }));
      api.hooks.afterMount.add(() => {
        doc.documentElement.classList.toggle('__ed-arrange', clicks() === 'arrange');
        emit('pick', null);
        emit('navigate', win.location.pathname);
        restore?.();
        restore = null;
        wake();
      });
      attachListeners();
      emit('connect', api);
    },
  };

  return bridge;
}
