import { gsap, reducedMotion } from '../lib/env.js';
import { transitions } from '../anim/engine.js';
import { lockScroll } from '../scroll.js';
import { CORE_STRINGS } from '../../render/content/strings.js';
import { PHONE_MQ } from '../../render/layout/grid.js';

const DEFAULTS = { open: { duration: 0.45, ease: 'expo.out' }, close: { duration: 0.3 } };
const timing = () => {
  const m = transitions.menu || {};
  return { open: { ...DEFAULTS.open, ...m.open }, close: { ...DEFAULTS.close, ...m.close } };
};

function createReveal({ el, panel, dim = null, yScale = 1 }) {
  let tl = null;
  let isOpen = false;
  const finish = () => {
    el.hidden = true;
  };

  function build() {
    const { open } = timing();
    const reduce = reducedMotion();
    const vars = reduce
      ? { duration: Math.min(0.2, open.duration), ease: 'none' }
      : { duration: open.duration, ease: open.ease };
    tl?.kill();
    tl = gsap.timeline({ paused: true, onReverseComplete: finish });
    if (!reduce) tl.fromTo(panel, { y: -(Number(open.y) || 0) * yScale }, { y: 0, ...vars }, 0);
    tl.fromTo(panel, { '--glass-alpha': 0 }, { '--glass-alpha': 1, ...vars }, 0);
    tl.fromTo([...panel.children], { opacity: 0 }, { opacity: 1, ...vars }, 0);
    if (dim)
      tl.fromTo(
        dim,
        { backgroundColor: 'rgba(0, 0, 0, 0)' },
        { backgroundColor: 'rgba(0, 0, 0, 0.35)', ...vars },
        0,
      );
  }

  return {
    el,
    get open() {
      return isOpen;
    },
    show() {
      if (isOpen) return;
      isOpen = true;
      el.hidden = false;
      if (!tl || tl.progress() === 0) build();
      tl.timeScale(1).play();
    },
    hide(instant = false) {
      if (!isOpen) return;
      isOpen = false;
      const { close } = timing();
      const duration = reducedMotion() ? Math.min(0.2, close.duration) : close.duration;
      if (!tl || instant || !duration || tl.progress() === 0) {
        finish();
        if (tl && tl.progress() > 0) tl.pause(0);
        return;
      }
      tl.timeScale(tl.duration() / duration).reverse();
    },
  };
}

const CLOSE_DELAY = 120;
const dropdowns = new Map();
let openToggle = null;
let closeTimer = null;

function cancelClose() {
  if (closeTimer) {
    clearTimeout(closeTimer);
    closeTimer = null;
  }
}

function scheduleClose(toggle) {
  cancelClose();
  closeTimer = setTimeout(() => {
    closeTimer = null;
    if (openToggle === toggle) hideDropdown();
  }, CLOSE_DELAY);
}

function dropdownFor(toggle) {
  if (!dropdowns.has(toggle)) {
    const panel = document.getElementById(toggle.getAttribute('aria-controls'));
    dropdowns.set(toggle, createReveal({ el: panel, panel }));
  }
  return dropdowns.get(toggle);
}

function showDropdown(toggle) {
  cancelClose();
  if (openToggle === toggle) return;
  if (openToggle) hideDropdown({ instant: true });
  openToggle = toggle;
  toggle.setAttribute('aria-expanded', 'true');
  dropdownFor(toggle).show();
}

function hideDropdown({ instant = false, focusToggle = false } = {}) {
  cancelClose();
  if (!openToggle) return;
  const toggle = openToggle;
  openToggle = null;
  toggle.setAttribute('aria-expanded', 'false');
  const reveal = dropdownFor(toggle);
  if (focusToggle || reveal.el.contains(document.activeElement)) toggle.focus();
  reveal.hide(instant);
}

let phoneMenu = null;

function setPhoneMenu(open, { focusToggle = false } = {}) {
  const menu = document.querySelector('[data-phone-menu]');
  const btn = document.querySelector('[data-menu-toggle]');
  if (!menu || !btn) return;
  phoneMenu ||= createReveal({
    el: menu,
    panel: menu.querySelector('.mmenu__panel'),
    dim: menu,
    yScale: 2,
  });
  if (open === phoneMenu.open) return;
  btn.setAttribute('aria-expanded', String(open));
  document.documentElement.classList.toggle('menu-open', open);
  const label = btn.querySelector('.menu-toggle__label');
  const textEl = label?.querySelector('span') || label;
  if (textEl) {
    if (open) {
      label.dataset.closedText = textEl.textContent;
      textEl.textContent = label.dataset.openLabel || CORE_STRINGS.header.close;
    } else {
      textEl.textContent = label.dataset.closedText || CORE_STRINGS.header.menu;
    }
  } else if (btn.hasAttribute('aria-label')) {
    if (open) {
      btn.dataset.closedLabel = btn.getAttribute('aria-label');
      btn.setAttribute('aria-label', btn.dataset.openLabel || CORE_STRINGS.header.close);
    } else {
      btn.setAttribute('aria-label', btn.dataset.closedLabel || CORE_STRINGS.header.menu);
    }
  }
  lockScroll(open);
  if (open) {
    phoneMenu.show();
  } else {
    if (focusToggle || menu.contains(document.activeElement)) btn.focus();
    phoneMenu.hide();
  }
}

export function closeMenus() {
  hideDropdown();
  setPhoneMenu(false);
}

let naturalMenuWidth = null;
let stopMenuFit = null;
let fitFrame = 0;
let naturalStale = false;

const rectOf = (el) =>
  el?.getBoundingClientRect?.() ?? { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 };

const styleOf = (el) => (window.getComputedStyle || globalThis.getComputedStyle)?.(el) || {};

function headerEl() {
  return document.querySelector('[data-header]');
}

function pillEl() {
  return document.querySelector('.nav__pill');
}

function phoneNow() {
  return !!window.matchMedia?.(PHONE_MQ)?.matches;
}

function invalidateNatural() {
  naturalMenuWidth = null;
}

function measureNatural() {
  const pill = pillEl();
  if (!pill) return 0;
  const nav = pill.closest('.nav');
  const navDisplay = nav?.style.display;
  const navVisibility = nav?.style.visibility;
  const navPosition = nav?.style.position;
  if (nav) {
    nav.style.display = 'flex';
    nav.style.visibility = 'hidden';
    nav.style.position = 'absolute';
  }
  const width = pill.style.width;
  const wrap = pill.style.flexWrap;
  pill.style.flexWrap = 'nowrap';
  pill.style.width = 'max-content';
  const box = rectOf(pill);
  const measured = box.width || pill.scrollWidth || pill.offsetWidth || 0;
  pill.style.width = width;
  pill.style.flexWrap = wrap;
  if (nav) {
    nav.style.display = navDisplay;
    nav.style.visibility = navVisibility;
    nav.style.position = navPosition;
  }
  return measured;
}

function cachedNatural() {
  if (naturalMenuWidth == null) naturalMenuWidth = measureNatural();
  return naturalMenuWidth;
}

function navEl() {
  return document.querySelector('.nav');
}

function shown(rect) {
  return rect.width > 0 && rect.height > 0;
}

function containsX(outer, inner) {
  return inner.left >= outer.left && inner.right <= outer.right;
}

function intersects(a, b) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

function pillBoxIn(nav, width) {
  const box = rectOf(nav);
  const justify = String(styleOf(nav).justifyContent || '');
  let left = box.left;
  if (justify.includes('center')) left = box.left + (box.width - width) / 2;
  else if (justify.includes('end') || justify === 'right') left = box.right - width;
  return {
    left,
    right: left + width,
    top: box.top,
    bottom: box.bottom,
    width,
    height: box.height,
  };
}

function obstacleRects(header) {
  const toggle = header.querySelector('[data-menu-toggle]');
  const right = header.querySelector('.header__right');
  return [
    header.querySelector('[data-header-item="logo"], .header__logo'),
    header.querySelector('[data-header-item="cta"]'),
    header.querySelector('[data-header-item="social"]'),
    ...(right ? [...right.children].filter((el) => el !== toggle) : []),
  ]
    .filter(Boolean)
    .map(rectOf)
    .filter(shown);
}

function withFitLayout(read) {
  const header = headerEl();
  if (!header) return read();
  const hadFit = header.hasAttribute('data-menu-fit');
  const hadCollapsed = header.hasAttribute('data-menu-collapsed');
  header.setAttribute('data-menu-fit', '');
  header.removeAttribute('data-menu-collapsed');
  try {
    return read();
  } finally {
    header.toggleAttribute('data-menu-fit', hadFit);
    header.toggleAttribute('data-menu-collapsed', hadCollapsed);
  }
}

function menuFits() {
  const header = headerEl();
  const nav = navEl();
  if (!header || !nav) return false;
  return withFitLayout(() => {
    const natural = cachedNatural();
    const navBox = rectOf(nav);
    if (!shown(navBox)) return false;
    const pill = pillBoxIn(nav, natural);
    if (!containsX(navBox, pill)) return false;
    return !obstacleRects(header).some((box) => intersects(pill, box));
  });
}

function setMenuFit(fit) {
  const header = headerEl();
  if (!header) return;
  header.toggleAttribute('data-menu-fit', fit);
  header.toggleAttribute('data-menu-collapsed', !fit);
}

function checkMenuFit() {
  if (phoneNow()) {
    setMenuFit(false);
    document.documentElement.classList.remove('menu-pending');
    return;
  }
  const fit = menuFits();
  setMenuFit(fit);
  if (fit) {
    hideDropdown({ instant: true });
    setPhoneMenu(false);
  }
  document.documentElement.classList.remove('menu-pending');
}

function runMenuFit() {
  fitFrame = 0;
  if (naturalStale) {
    naturalStale = false;
    invalidateNatural();
  }
  checkMenuFit();
}

function queueMenuFit(remeasure = false) {
  if (remeasure) naturalStale = true;
  if (fitFrame) return;
  fitFrame = requestAnimationFrame(runMenuFit);
}

function watchMenuFit() {
  stopMenuFit?.();
  const header = headerEl();
  const pill = pillEl();
  const onResize = () => queueMenuFit();
  const onNatural = () => queueMenuFit(true);
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => queueMenuFit()) : null;
  if (ro && header) {
    ro.observe(header);
    header
      .querySelectorAll(
        '[data-header-item="logo"], .header__logo, [data-header-item="cta"], [data-header-item="social"], .header__right',
      )
      .forEach((el) => ro.observe(el));
  }
  const mo =
    pill && typeof MutationObserver === 'function' ? new MutationObserver(() => onNatural()) : null;
  mo?.observe(pill, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['class', 'hidden'],
  });
  window.addEventListener('resize', onResize);
  const phoneMq = window.matchMedia?.(PHONE_MQ);
  phoneMq?.addEventListener?.('change', onResize);
  const fonts = document.fonts;
  fonts?.addEventListener?.('loadingdone', onNatural);
  fonts?.ready?.then?.(onNatural);
  stopMenuFit = () => {
    ro?.disconnect();
    mo?.disconnect();
    window.removeEventListener('resize', onResize);
    phoneMq?.removeEventListener?.('change', onResize);
    fonts?.removeEventListener?.('loadingdone', onNatural);
    if (fitFrame) cancelAnimationFrame(fitFrame);
    fitFrame = 0;
    naturalStale = false;
    stopMenuFit = null;
  };
}

export function initMenu() {
  cancelClose();
  dropdowns.clear();
  openToggle = null;
  phoneMenu = null;
  invalidateNatural();
  naturalStale = false;
  if (fitFrame) cancelAnimationFrame(fitFrame);
  fitFrame = 0;
  document.querySelectorAll('[data-dropdown-toggle]').forEach((toggle) => {
    const group = toggle.closest('.nav__group') || toggle;
    toggle.addEventListener('click', (e) => {
      e.stopPropagation();
      if (openToggle === toggle) hideDropdown();
      else showDropdown(toggle);
    });
    group.addEventListener('mouseenter', () => showDropdown(toggle));
    group.addEventListener('mouseleave', () => {
      if (openToggle === toggle) scheduleClose(toggle);
    });
  });
  document.querySelectorAll('[data-mmenu-toggle]').forEach((toggle) => {
    toggle.addEventListener('click', () => {
      const panel = document.getElementById(toggle.getAttribute('aria-controls'));
      if (!panel) return;
      const expanded = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', String(!expanded));
      panel.hidden = expanded;
    });
  });
  document
    .querySelector('[data-menu-toggle]')
    ?.addEventListener('click', () => setPhoneMenu(!phoneMenu?.open));
  document.addEventListener('click', (e) => {
    if (openToggle && !dropdownFor(openToggle).el.contains(e.target)) hideDropdown();
    if (phoneMenu?.open && e.target.matches?.('[data-phone-menu]')) setPhoneMenu(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (openToggle) hideDropdown({ focusToggle: true });
    if (phoneMenu?.open) setPhoneMenu(false, { focusToggle: true });
  });
  watchMenuFit();
  checkMenuFit();
}

export function updateActiveNav(pathname) {
  document.querySelectorAll('[data-nav]').forEach((a) => {
    a.classList.toggle('is-active', a.dataset.nav === pathname);
    if (a.dataset.nav === pathname) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  document.querySelectorAll('[data-nav-section]').forEach((b) => {
    const active = b.dataset.navSection.split(',').some((p) => pathname.startsWith(p));
    b.classList.toggle('is-active', active);
  });
}
