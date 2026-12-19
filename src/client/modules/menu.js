import { gsap, reducedMotion } from '../lib/env.js';
import { transitions } from '../anim/engine.js';
import { lockScroll } from '../scroll.js';
import { CORE_STRINGS } from '../../render/content/strings.js';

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

export function initMenu() {
  cancelClose();
  dropdowns.clear();
  openToggle = null;
  phoneMenu = null;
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
  window
    .matchMedia('(min-width: 900px)')
    .addEventListener('change', (m) => m.matches && setPhoneMenu(false));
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
