import './styles/main.scss';
import customCss from 'virtual:site-custom-css';
import { gsap, ScrollTrigger } from './lib/env.js';
import {
  mount as mountAnimations,
  config as animationConfig,
  resolve as resolveAnimation,
  resolveWidget as resolveWidgetAnimation,
  setConfig,
  pageKey,
} from './anim/engine.js';
import { flags } from './anim/flags.js';
import { initRouter, navigate, replayCurtain, setPageCurtains } from './router.js';
import { initMenu, updateActiveNav } from './modules/menu.js';
import { applyAccent } from './theme.js';
import { applyPalette } from './palette.js';
import { imageFade } from './modules/image-fade.js';
import { contactForms } from './modules/form.js';
import { watchRows } from './modules/rows.js';
import { anchors } from './modules/anchors.js';
import { backdrop } from './modules/backdrop.js';
import { fitText } from './modules/fit.js';
import { watchHeaderOverlay, watchNavHeight } from './modules/navbar.js';
import { watchGutter } from './modules/gutter.js';
import { initConsent } from './consent.js';
import listClient from '../widgets/list/client.js';
import siteWidgets from 'virtual:site-widgets/client';

// the early dev stylesheet gives way to Vite's, which is in now and receives HMR
if (import.meta.env.DEV) document.getElementById('ew-dev-css')?.remove();

if (import.meta.env.DEV) {
  let el = document.getElementById('ew-custom-css');
  if (!el) {
    el = document.createElement('style');
    el.id = 'ew-custom-css';
  }
  el.textContent = typeof customCss === 'string' ? customCss : '';
  document.head.append(el);
}

const widgetModule =
  ({ type, init }) =>
  (root) => {
    const off = [...root.querySelectorAll(`.wgt--${type}`)].map((el) => init(el));
    return () => off.forEach((fn) => typeof fn === 'function' && fn());
  };
const siteModules = [{ type: 'list', init: listClient }, ...siteWidgets].map(widgetModule);

const pageModules = [imageFade, contactForms, anchors, fitText, ...siteModules];
const footerModules = [imageFade, contactForms, fitText, ...siteModules];
const hooks = { beforeMount: new Set(), afterMount: new Set() };
let current = null;
let frozen = false;

function movePortals(view) {
  const portal = document.getElementById('portal');
  view.querySelectorAll('[data-portal]').forEach((el) => portal.appendChild(el));
  return portal;
}

const backdrops = new WeakMap();
function showBackdrop(view, el = view.querySelector('[data-backdrop]') ?? backdrops.get(view)) {
  backdrops.set(view, el || null);
  document.getElementById('backdrop').replaceChildren(...(el ? [el] : []));
  return backdrop(el);
}

const footerEl = () => document.querySelector('[data-footer]');
const headerEl = () => document.querySelector('header');

const noop = { revert() {} };
const startAnimations = (view, portal) =>
  frozen ? noop : mountAnimations(view, { extraRoots: [portal, footerEl()].filter(Boolean) });

function mount(view, { first = false } = {}) {
  const portal = movePortals(view);
  hooks.beforeMount.forEach((fn) => fn(view));
  applyAccent(view.dataset.accent, { instant: first });
  applyPalette(view.dataset.palette);
  updateActiveNav(location.pathname);
  document.documentElement.dataset.page = view.dataset.page;
  const onchange = () => keepScroll(() => ScrollTrigger.refresh());
  const foot = footerEl();
  const head = headerEl();
  const rows = watchRows(view, { onchange, measured: import.meta.env.DEV });
  const footRows = foot ? watchRows(foot, { onchange, measured: import.meta.env.DEV }) : null;
  const anim = startAnimations(view, portal);
  const cleanups = [
    ...pageModules.map((m) => m(view)),
    ...(foot ? footerModules.map((m) => m(foot)) : []),
    ...(head ? [imageFade(head)] : []),
  ].filter(Boolean);
  current = {
    view,
    portal,
    anim,
    rows: {
      reflow: () =>
        [rows, footRows]
          .filter(Boolean)
          .map((r) => r.reflow())
          .some(Boolean),
      stop: () => [rows, footRows].forEach((r) => r?.stop()),
    },
    backdrop: showBackdrop(view),
    revert() {
      this.rows.stop();
      this.backdrop?.();
      cleanups.forEach((fn) => fn());
      this.anim.revert();
      portal.replaceChildren();
    },
  };
  requestAnimationFrame(() => keepScroll(() => ScrollTrigger.refresh()));
  hooks.afterMount.forEach((fn) => fn(view));
  window.dispatchEvent(new Event('router:navigated'));
}

function unmount() {
  current?.revert();
  current = null;
}

function remountAnimations() {
  if (!current) return;
  current.anim.revert();
  current.anim = startAnimations(current.view, current.portal);
  ScrollTrigger.refresh();
}

function keepScroll(fn) {
  const y = window.scrollY;
  fn();
  if (window.scrollY !== y) window.scrollTo(0, y);
}

function connectEditor() {
  const api = {
    gsap,
    ScrollTrigger,
    animations: animationConfig,
    resolve: resolveAnimation,
    pageKey,
    hooks,
    navigate,
    replayCurtain: (label, curtain) => replayCurtain(label, curtain),
    setPageCurtains,
    view: () => current?.view || null,
    setAnimations: (next) => setConfig(next),
    remount: remountAnimations,
    resolveWidget: resolveWidgetAnimation,
    replay(el) {
      if (frozen || !current?.anim.replay?.(el)) return false;
      ScrollTrigger.refresh();
      return true;
    },
    reflow() {
      if (current?.rows.reflow()) keepScroll(() => ScrollTrigger.refresh());
    },
    refresh: () => keepScroll(() => ScrollTrigger.refresh()),
    setBackdrop(markup) {
      if (!current) return;
      current.backdrop?.();
      const tpl = document.createElement('template');
      tpl.innerHTML = markup || '';
      current.backdrop = showBackdrop(current.view, tpl.content.firstElementChild);
      keepScroll(() => ScrollTrigger.refresh());
    },
    remountView() {
      if (!current) return;
      const { view } = current;
      current.revert();
      mount(view);
    },
    freeze() {
      frozen = true;
      remountAnimations();
    },
    unfreeze() {
      frozen = false;
      remountAnimations();
    },
    scrollTo(target, { smooth = true } = {}) {
      if (typeof target === 'number')
        window.scrollTo({ top: target, behavior: smooth ? 'smooth' : 'instant' });
      else target?.scrollIntoView({ behavior: smooth ? 'smooth' : 'instant', block: 'center' });
    },
    scrollTop(y) {
      if (y === undefined) return window.scrollY;
      window.scrollTo(0, y);
    },
    scrollRange(el) {
      const st = ScrollTrigger.create({ trigger: el, start: 'top bottom', end: 'bottom top' });
      const range = { start: st.start, end: st.end, max: ScrollTrigger.maxScroll(window) };
      st.kill();
      return range;
    },
  };
  window.__site = api;

  window.addEventListener('keydown', (e) => {
    if (
      window.parent === window &&
      (e.metaKey || e.ctrlKey) &&
      e.shiftKey &&
      e.key.toLowerCase() === 'e'
    ) {
      e.preventDefault();
      location.href = `${location.pathname}?edit`;
    }
  });

  import.meta.hot?.on('site:changed', () => {
    if (!flags.preview) location.reload();
  });

  try {
    const host = window.parent !== window ? window.parent.__siteEditor : null;
    if (!host) return;
    flags.preview = true;
    host.connect(api, window);
  } catch {
    // not inside the editor, or a cross-origin parent
  }
}

const FONT_WAIT_MS = 1500;

async function start() {
  if (import.meta.env.DEV) connectEditor();
  watchNavHeight();
  watchHeaderOverlay();
  watchGutter();
  initMenu();
  initConsent();
  initRouter({ mount, unmount, prepare: movePortals });
  await Promise.race([document.fonts?.ready, new Promise((r) => setTimeout(r, FONT_WAIT_MS))]);
  mount(document.querySelector('[data-router-view]'), { first: true });
  document.documentElement.classList.remove('anim-pending');
}

start();
