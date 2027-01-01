import { mock } from 'bun:test';
mock.module('@site-content/animations.json', () => ({
  default: { transitions: { menu: { open: { duration: 0 }, close: { duration: 0 } } } },
}));
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import * as sass from 'sass';
import { fileURLToPath } from 'node:url';
import { header, phoneMenu } from '../../src/render/shell/header.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function setupMenuDom() {
  const ctx = {
    site: { name: 'Demo', social: [] },
    header: {
      version: 1,
      menu: [
        {
          id: 'mn-a',
          label: 'Treatments',
          href: '/treatments/',
          all: 'All treatments',
          children: [{ id: 'mn-a1', label: 'Acne', href: '/treatments/acne/' }],
        },
        {
          id: 'mn-b',
          label: 'Shop',
          href: '/shop/',
          children: [{ id: 'mn-b1', label: 'Serums', href: '/shop/serums/' }],
        },
      ],
    },
    routes: [
      { id: 'pag-a', path: '/treatments/', name: 'Treatments' },
      { id: 'pag-a1', path: '/treatments/acne/', name: 'Acne' },
      { id: 'pag-b', path: '/shop/', name: 'Shop' },
      { id: 'pag-b1', path: '/shop/serums/', name: 'Serums' },
    ],
    strings: { header: { main: 'Main', menu: 'Menu', close: 'Close', phone: 'Menu' } },
  };
  const { document, window } = parseHTML('<!doctype html><html><body></body></html>');
  document.body.innerHTML = header(ctx) + phoneMenu(ctx);
  window.history = { scrollRestoration: 'auto' };
  Object.assign(globalThis, {
    document,
    window,
    history: window.history,
    requestAnimationFrame: (f) => setTimeout(f, 16),
    cancelAnimationFrame: clearTimeout,
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    matchMedia: () => ({ addEventListener() {}, matches: false }),
  });
  return { document, window };
}

const fire = (el, event) => {
  try {
    el.dispatchEvent(event);
  } catch {
    // linkedom has no CSS engine for GSAP tweens
  }
};

test('desktop hover opens dropdown, grace delay closes on leave, entering another closes previous', async () => {
  const { document, window } = setupMenuDom();
  const { initMenu } = await import('../../src/client/modules/menu.js');
  initMenu();

  const [groupA, groupB] = [...document.querySelectorAll('.nav__group')];
  const toggleA = groupA.querySelector('[data-dropdown-toggle]');
  const panelA = document.getElementById(toggleA.getAttribute('aria-controls'));
  const toggleB = groupB.querySelector('[data-dropdown-toggle]');
  const panelB = document.getElementById(toggleB.getAttribute('aria-controls'));

  fire(groupA, new window.Event('mouseenter'));
  assert.equal(toggleA.getAttribute('aria-expanded'), 'true');
  assert.equal(panelA.hidden, false);

  fire(groupA, new window.Event('mouseleave'));
  await wait(40);
  assert.equal(toggleA.getAttribute('aria-expanded'), 'true');
  fire(groupA, new window.Event('mouseenter'));
  await wait(140);
  assert.equal(toggleA.getAttribute('aria-expanded'), 'true');
  assert.equal(panelA.hidden, false);

  fire(groupB, new window.Event('mouseenter'));
  assert.equal(toggleA.getAttribute('aria-expanded'), 'false');
  assert.equal(panelA.hidden, true);
  assert.equal(toggleB.getAttribute('aria-expanded'), 'true');
  assert.equal(panelB.hidden, false);

  fire(groupB, new window.Event('mouseleave'));
  await wait(160);
  assert.equal(toggleB.getAttribute('aria-expanded'), 'false');
  assert.equal(panelB.hidden, true);
});

test('click toggle and Escape still open and close desktop dropdown', async () => {
  const { document, window } = setupMenuDom();
  const { initMenu } = await import('../../src/client/modules/menu.js');
  initMenu();

  const toggle = document.querySelector('[data-dropdown-toggle]');
  const panel = document.getElementById(toggle.getAttribute('aria-controls'));

  fire(toggle, new window.Event('click', { bubbles: true }));
  assert.equal(toggle.getAttribute('aria-expanded'), 'true');
  assert.equal(panel.hidden, false);

  const esc = new window.Event('keydown', { bubbles: true });
  esc.key = 'Escape';
  fire(document, esc);
  assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  assert.equal(panel.hidden, true);
});

const styles = fileURLToPath(new URL('../../src/client/styles/', import.meta.url));
const chromeCss = () => sass.compile(styles + '_chrome.scss', { loadPaths: [styles] }).css;

const box = (left, width, top = 0, height = 40) => ({
  left,
  right: left + width,
  width,
  top,
  bottom: top + height,
  height,
});

function setupCollapseDom({
  phone = false,
  headerWidth = 1200,
  natural = 400,
  logo = 160,
  logoCollapsed = null,
  cta = 0,
  social = 0,
  socialIcons = false,
  socialLinks = [],
  startCollapsed = false,
  navLeft = 0,
  navWidth = null,
  stateBoxes = false,
} = {}) {
  const ctx = {
    site: {
      name: 'Demo',
      social: socialLinks.length
        ? socialLinks
        : [
            { label: 'Instagram', url: 'https://instagram.com/a' },
            { label: 'Facebook', url: 'https://facebook.com/a' },
            { label: 'YouTube', url: 'https://youtube.com/a' },
          ],
    },
    header: {
      version: 1,
      menu: [
        { id: 'mn-a', label: 'Treatments', href: '/treatments/' },
        { id: 'mn-b', label: 'Shop', href: '/shop/' },
        { id: 'mn-c', label: 'About', href: '/about/' },
      ],
      cta: { show: true, label: 'Book', href: '/book/' },
      socialIcons,
    },
    routes: [],
    strings: { header: { main: 'Main', menu: 'Menu', close: 'Close', phone: 'Menu' } },
  };
  const { document, window } = parseHTML(
    '<!doctype html><html class="js menu-pending"><body></body></html>',
  );
  document.body.innerHTML = header(ctx) + phoneMenu(ctx);
  window.history = { scrollRestoration: 'auto' };
  const headerEl = document.querySelector('[data-header]');
  const pill = document.querySelector('.nav__pill');
  const nav = document.querySelector('.nav');
  const logoEl = document.querySelector('[data-header-item="logo"], .header__logo');
  const ctaEl = document.querySelector('[data-header-item="cta"]');
  const socialEl = document.querySelector('[data-header-item="social"]');
  const right = document.querySelector('.header__right');
  const state = {
    headerWidth,
    natural,
    logo,
    logoCollapsed: logoCollapsed ?? logo,
    cta,
    social,
    navLeft,
    navWidth: navWidth ?? headerWidth,
    reads: 0,
    phone,
  };
  const fitLayout = () =>
    headerEl.hasAttribute('data-menu-fit') && !headerEl.hasAttribute('data-menu-collapsed');
  const apply = () => {
    headerEl.getBoundingClientRect = () => box(0, state.headerWidth);
    nav.getBoundingClientRect = () => {
      if (stateBoxes && !fitLayout()) return box(0, 0);
      const width = navWidth == null ? state.headerWidth : state.navWidth;
      return box(state.navLeft, width);
    };
    if (logoEl) {
      logoEl.getBoundingClientRect = () => {
        const width = stateBoxes && !fitLayout() ? state.logoCollapsed : state.logo;
        return box(0, width);
      };
    }
    if (ctaEl)
      ctaEl.getBoundingClientRect = () =>
        box(state.headerWidth - state.social - state.cta, state.cta);
    if (socialEl)
      socialEl.getBoundingClientRect = () => box(state.headerWidth - state.social, state.social);
    if (right) right.getBoundingClientRect = () => box(state.headerWidth, 0);
    pill.getBoundingClientRect = () => {
      state.reads += 1;
      return box(0, state.natural);
    };
  };
  apply();
  const listeners = { resize: [], phone: [], fonts: [], mutate: [] };
  Object.assign(globalThis, {
    document,
    window,
    history: window.history,
    requestAnimationFrame: (f) => setTimeout(f, 16),
    cancelAnimationFrame: clearTimeout,
    getComputedStyle: (el) => ({
      getPropertyValue: () => '',
      paddingLeft: '0px',
      paddingRight: '0px',
      marginLeft: '0px',
      marginRight: '0px',
      gap: '0px',
      columnGap: '0px',
      justifyContent: el?.classList?.contains('nav') ? 'center' : '',
    }),
    matchMedia: (q) => ({
      matches: String(q).includes('760') ? state.phone : false,
      addEventListener: (type, fn) => {
        if (type === 'change') listeners.phone.push(fn);
      },
      removeEventListener() {},
    }),
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    MutationObserver: class {
      constructor(cb) {
        this.cb = cb;
        listeners.mutate.push(this);
      }
      observe() {}
      disconnect() {}
    },
  });
  window.getComputedStyle = globalThis.getComputedStyle;
  window.matchMedia = globalThis.matchMedia;
  const addWin = window.addEventListener.bind(window);
  window.addEventListener = (type, fn, opts) => {
    if (type === 'resize') listeners.resize.push(fn);
    return addWin(type, fn, opts);
  };
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: {
      addEventListener: (type, fn) => {
        if (type === 'loadingdone') listeners.fonts.push(fn);
      },
      removeEventListener() {},
      ready: new Promise(() => {}),
    },
  });
  if (startCollapsed) {
    headerEl.setAttribute('data-menu-collapsed', '');
    headerEl.removeAttribute('data-menu-fit');
  }
  return { document, window, headerEl, pill, state, apply, listeners, ctx };
}

async function bootCollapse(opts) {
  const env = setupCollapseDom(opts);
  const { initMenu } = await import('../../src/client/modules/menu.js');
  initMenu();
  return env;
}

test('fits, exactly or with room: menu items shown, no hamburger', async () => {
  const room = await bootCollapse({
    headerWidth: 1200,
    natural: 400,
    logo: 160,
    cta: 120,
    social: 80,
  });
  assert.equal(room.headerEl.hasAttribute('data-menu-fit'), true);
  assert.equal(room.headerEl.hasAttribute('data-menu-collapsed'), false);

  const exact = await bootCollapse({ headerWidth: 480, natural: 480, logo: 0, cta: 0, social: 0 });
  assert.equal(exact.headerEl.hasAttribute('data-menu-fit'), true);
  assert.equal(exact.headerEl.hasAttribute('data-menu-collapsed'), false);
});

test('does not fit on desktop or tablet: hamburger, panel only menu items, social and CTA stay in the header', async () => {
  const env = await bootCollapse({
    headerWidth: 900,
    natural: 700,
    logo: 180,
    cta: 140,
    social: 120,
    socialIcons: true,
  });
  assert.equal(env.headerEl.hasAttribute('data-menu-collapsed'), true);
  assert.equal(env.headerEl.hasAttribute('data-menu-fit'), false);
  assert.ok(env.document.querySelector('[data-menu-toggle]'));
  assert.ok(env.document.querySelector('[data-header-item="cta"]'));
  assert.ok(env.document.querySelector('[data-header-item="social"]'));
  const css = chromeCss();
  const above = css.slice(
    css.indexOf('@media (min-width: 761px)'),
    css.indexOf('@media (max-width: 760px)'),
  );
  assert.match(above, /\.mmenu__cta,\s*\.mmenu__foot \{\s*display: none;/);
  assert.ok(env.document.querySelector('.mmenu__cta'));
  assert.ok(env.document.querySelector('.mmenu__nav .mmenu__big, .mmenu__nav a'));
});

test('phone 760px: hamburger; social and CTA only in the panel, including more than two social icons', async () => {
  const env = await bootCollapse({
    phone: true,
    headerWidth: 760,
    natural: 200,
    socialIcons: true,
    socialLinks: [
      { label: 'Instagram', url: 'https://instagram.com/a' },
      { label: 'Facebook', url: 'https://facebook.com/a' },
      { label: 'YouTube', url: 'https://youtube.com/a' },
    ],
  });
  assert.equal(env.headerEl.hasAttribute('data-menu-collapsed'), true);
  const foot = [...env.document.querySelectorAll('.mmenu__foot .nav__social')];
  assert.equal(foot.length, 3);
  assert.deepEqual(
    foot.map((a) => a.getAttribute('aria-label')),
    ['Instagram', 'Facebook', 'YouTube'],
  );
  assert.ok(env.document.querySelector('.mmenu__cta'));
  const css = chromeCss();
  const phone = css.slice(css.indexOf('@media (max-width: 760px)'));
  assert.match(phone, /\.header__grid > \[data-header-item=cta\]/);
  assert.match(phone, /display: none/);
});

test('no oscillation: same width keeps state, resize switches once, cached natural width, font or content remeasures', async () => {
  const env = await bootCollapse({
    headerWidth: 640,
    natural: 480,
    logo: 80,
    startCollapsed: true,
  });
  assert.equal(env.headerEl.hasAttribute('data-menu-fit'), true);
  const readsAfterFit = env.state.reads;
  env.listeners.resize.forEach((fn) => fn());
  env.listeners.resize.forEach((fn) => fn());
  await wait(20);
  assert.equal(env.headerEl.hasAttribute('data-menu-fit'), true);
  assert.equal(env.state.reads, readsAfterFit);

  env.state.headerWidth = 639;
  env.apply();
  env.listeners.resize.forEach((fn) => fn());
  await wait(20);
  assert.equal(env.headerEl.hasAttribute('data-menu-collapsed'), true);
  env.listeners.resize.forEach((fn) => fn());
  await wait(20);
  assert.equal(env.headerEl.hasAttribute('data-menu-collapsed'), true);
  assert.equal(env.state.reads, readsAfterFit);

  env.state.headerWidth = 640;
  env.apply();
  env.listeners.resize.forEach((fn) => fn());
  await wait(20);
  assert.equal(env.headerEl.hasAttribute('data-menu-fit'), true);
  assert.equal(env.state.reads, readsAfterFit);

  env.state.natural = 600;
  env.pill.textContent = 'Treatments Shop About Extra';
  env.listeners.mutate.forEach((mo) => mo.cb());
  await wait(20);
  assert.ok(env.state.reads > readsAfterFit);
  const readsAfterContent = env.state.reads;
  env.listeners.fonts.forEach((fn) => fn());
  await wait(20);
  assert.ok(env.state.reads > readsAfterContent);

  const collapsedFirst = await bootCollapse({
    headerWidth: 639,
    natural: 480,
    logo: 80,
  });
  assert.equal(collapsedFirst.headerEl.hasAttribute('data-menu-collapsed'), true);
  collapsedFirst.listeners.resize.forEach((fn) => fn());
  await wait(20);
  assert.equal(collapsedFirst.headerEl.hasAttribute('data-menu-collapsed'), true);
});

test('a resize arriving during a pending check is still applied', async () => {
  const env = await bootCollapse({ headerWidth: 800, natural: 480, logo: 160 });
  assert.equal(env.headerEl.hasAttribute('data-menu-fit'), true);
  const pending = [];
  globalThis.requestAnimationFrame = (fn) => {
    pending.push(fn);
    return pending.length;
  };
  env.listeners.resize.forEach((fn) => fn());
  env.state.headerWidth = 600;
  env.apply();
  env.listeners.resize.forEach((fn) => fn());
  pending.splice(0).forEach((fn) => fn());
  assert.equal(env.headerEl.hasAttribute('data-menu-collapsed'), true);
  assert.equal(env.headerEl.hasAttribute('data-menu-fit'), false);
});

test('before the first check the menu row is not visible; after it only the chosen state is visible', async () => {
  const css = chromeCss();
  assert.match(css, /html\.js\.menu-pending \.nav \{\s*visibility: hidden;/);
  const above = css.slice(
    css.indexOf('@media (min-width: 761px)'),
    css.indexOf('@media (max-width: 760px)'),
  );
  assert.doesNotMatch(above, /html\.no-js \.nav/);
  assert.doesNotMatch(above, /html\.no-js \.menu-toggle/);
  const env = setupCollapseDom({ headerWidth: 1200, natural: 300, logo: 120 });
  assert.equal(env.document.documentElement.classList.contains('menu-pending'), true);
  const { initMenu } = await import('../../src/client/modules/menu.js');
  initMenu();
  assert.equal(env.document.documentElement.classList.contains('menu-pending'), false);
  assert.equal(env.headerEl.hasAttribute('data-menu-fit'), true);
  assert.equal(env.headerEl.hasAttribute('data-menu-collapsed'), false);

  const tight = await bootCollapse({ headerWidth: 500, natural: 480, logo: 160 });
  assert.equal(tight.document.documentElement.classList.contains('menu-pending'), false);
  assert.equal(tight.headerEl.hasAttribute('data-menu-collapsed'), true);
  assert.equal(tight.headerEl.hasAttribute('data-menu-fit'), false);
});

test('centered pill overlapping a wide logo with a narrow right side collapses', async () => {
  const env = await bootCollapse({
    headerWidth: 1200,
    natural: 600,
    logo: 400,
    cta: 60,
    social: 40,
  });
  assert.equal(env.headerEl.hasAttribute('data-menu-collapsed'), true);
  assert.equal(env.headerEl.hasAttribute('data-menu-fit'), false);
});

test('placed menu area narrower than the pill collapses even when the header has room', async () => {
  const env = await bootCollapse({
    headerWidth: 1200,
    natural: 500,
    logo: 80,
    navLeft: 400,
    navWidth: 300,
  });
  assert.equal(env.headerEl.hasAttribute('data-menu-collapsed'), true);
  assert.equal(env.headerEl.hasAttribute('data-menu-fit'), false);
});

test('a logo whose width differs between fit and collapsed states stays stable at the same width', async () => {
  const env = await bootCollapse({
    headerWidth: 1200,
    natural: 600,
    logo: 400,
    logoCollapsed: 80,
    cta: 60,
    social: 40,
    startCollapsed: true,
    stateBoxes: true,
  });
  assert.equal(env.headerEl.hasAttribute('data-menu-collapsed'), true);
  assert.equal(env.headerEl.hasAttribute('data-menu-fit'), false);
  env.listeners.resize.forEach((fn) => fn());
  await wait(20);
  assert.equal(env.headerEl.hasAttribute('data-menu-collapsed'), true);
  env.listeners.resize.forEach((fn) => fn());
  await wait(20);
  assert.equal(env.headerEl.hasAttribute('data-menu-collapsed'), true);
  assert.equal(env.headerEl.hasAttribute('data-menu-fit'), false);
});

const SOCIAL_LINKS = [
  { label: 'Instagram', url: 'https://instagram.com/a' },
  { label: 'Facebook', url: 'https://facebook.com/a' },
  { label: 'YouTube', url: 'https://youtube.com/a' },
];

function splitSelectors(text) {
  const out = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth--;
    else if (ch === ',' && depth === 0) {
      const part = text.slice(start, i).trim();
      if (part) out.push(part);
      start = i + 1;
    }
  }
  const tail = text.slice(start).trim();
  if (tail) out.push(tail);
  return out;
}

function chromeRules(css, phone) {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [];
  const take = (block) => {
    let i = 0;
    while (i < block.length) {
      while (i < block.length && /\s/.test(block[i])) i++;
      if (i >= block.length) break;
      if (block[i] === '@') {
        const brace = block.indexOf('{', i);
        if (brace === -1) break;
        let depth = 1;
        let j = brace + 1;
        while (j < block.length && depth > 0) {
          if (block[j] === '{') depth++;
          else if (block[j] === '}') depth--;
          j++;
        }
        const query = block.slice(i, brace);
        const inner = block.slice(brace + 1, j - 1);
        const max = /max-width:\s*760px/.test(query);
        const min = /min-width:\s*761px/.test(query);
        if ((!max && !min) || (phone ? max : min)) take(inner);
        i = j;
        continue;
      }
      const brace = block.indexOf('{', i);
      if (brace === -1) break;
      const close = block.indexOf('}', brace + 1);
      if (close === -1) break;
      const declarations = {};
      for (const part of block.slice(brace + 1, close).split(';')) {
        const colon = part.indexOf(':');
        if (colon === -1) continue;
        const prop = part.slice(0, colon).trim();
        const value = part.slice(colon + 1).trim();
        if (prop && value) declarations[prop] = value;
      }
      for (const selector of splitSelectors(block.slice(i, brace).trim()))
        rules.push({ selector, declarations });
      i = close + 1;
    }
  };
  take(clean);
  return rules;
}

function specificityOf(selector) {
  const attrs = (selector.match(/\[[^\]]*\]/g) || []).length;
  const stripped = selector.replace(/\[[^\]]*\]/g, '').replace(/:(not|is|has)\(/g, '(');
  const classes = (stripped.match(/\.[a-z_-][\w-]*/gi) || []).length + attrs;
  const ids = (stripped.match(/#[a-z_-][\w-]*/gi) || []).length;
  const tags = (stripped.replace(/[#.][a-z_-][\w-]*/gi, ' ').match(/\b[a-z][\w-]*/gi) || []).length;
  return ids * 100 + classes * 10 + tags;
}

function matchedStyle(el, rules) {
  const winners = {};
  rules.forEach((rule, order) => {
    try {
      if (!el.matches(rule.selector)) return;
    } catch {
      return;
    }
    const spec = specificityOf(rule.selector);
    for (const [prop, value] of Object.entries(rule.declarations)) {
      const prev = winners[prop];
      if (!prev || spec > prev.spec || (spec === prev.spec && order >= prev.order))
        winners[prop] = { value, spec, order };
    }
  });
  return Object.fromEntries(Object.entries(winners).map(([k, v]) => [k, v.value]));
}

function matchingSelectors(el, rules) {
  return rules.filter((rule) => {
    try {
      return el.matches(rule.selector);
    } catch {
      return false;
    }
  });
}

function renderSocialHeader({
  htmlClass = 'js',
  fit = false,
  collapsed = false,
  socialArea,
  rows,
} = {}) {
  const ctx = {
    site: { name: 'Demo', social: SOCIAL_LINKS },
    header: {
      version: 1,
      menu: [{ id: 'mn-a', label: 'Treatments', href: '/treatments/' }],
      cta: { show: true, label: 'Book', href: '/book/' },
      socialIcons: true,
      ...(socialArea ? { socialArea } : {}),
      ...(rows ? { rows } : {}),
    },
    routes: [],
    strings: { header: { main: 'Main', menu: 'Menu', close: 'Close', phone: 'Menu' } },
  };
  const { document } = parseHTML(
    `<!doctype html><html class="${htmlClass}"><body>${header(ctx)}${phoneMenu(ctx)}</body></html>`,
  );
  const headerEl = document.querySelector('[data-header]');
  if (fit) headerEl.setAttribute('data-menu-fit', '');
  if (collapsed) headerEl.setAttribute('data-menu-collapsed', '');
  return {
    document,
    headerEl,
    social: document.querySelector('[data-header-item="social"]'),
  };
}

const placedSocialArea = { row: 5, rows: 3 };
const stretchSel = (sel) =>
  /data-placed/.test(sel) && /social/.test(sel) && !/nav__social|social-icon/.test(sel);

test('placed header social fills its socialArea above 760px when the menu is expanded', () => {
  const css = chromeCss();
  const rules = chromeRules(css, false);
  for (const state of [
    { htmlClass: 'js', fit: true },
    { htmlClass: 'no-js' },
    { htmlClass: 'js menu-pending' },
  ]) {
    const { social } = renderSocialHeader({ ...state, socialArea: placedSocialArea });
    assert.equal(social.hasAttribute('data-placed'), true);
    assert.match(social.getAttribute('style') || '', /--rs:3/);
    const style = matchedStyle(social, rules);
    assert.equal(style.height, '100%');
    assert.equal(style['align-self'], 'stretch');
    assert.notEqual(style.display, 'none');
    const link = social.querySelector('.nav__social');
    const icon = social.querySelector('.social-icon');
    assert.equal(matchedStyle(link, rules).height, '100%');
    assert.equal(matchedStyle(icon, rules).height, '100%');
  }
});

test('placed header social keeps socialArea rows when the menu collapses above 760px', () => {
  const css = chromeCss();
  const rules = chromeRules(css, false);
  const stretchHeight = '100%';
  for (const state of [
    { htmlClass: 'js', collapsed: true },
    { htmlClass: 'js' },
  ]) {
    const env = renderSocialHeader({ ...state, socialArea: placedSocialArea });
    const { social } = env;
    assert.equal(social.hasAttribute('data-placed'), true);
    assert.match(social.getAttribute('style') || '', /--rs:3/);
    const style = matchedStyle(social, rules);
    assert.notEqual(style.display, 'none');
    assert.equal(style['align-self'], 'center');
    assert.equal(style.height, 'calc(var(--rs) * var(--grid-row))');
    const stretched = matchingSelectors(social, rules).filter(
      (rule) => stretchSel(rule.selector) && rule.declarations.height === stretchHeight,
    );
    assert.equal(stretched.length, 0);
    const link = social.querySelector('.nav__social');
    const icon = social.querySelector('.social-icon');
    assert.equal(matchedStyle(link, rules).height, '100%');
    assert.equal(matchedStyle(icon, rules).height, '100%');
    env.headerEl.setAttribute('data-menu-fit', '');
    env.headerEl.removeAttribute('data-menu-collapsed');
    env.document.documentElement.className = 'js';
    const restored = matchedStyle(social, rules);
    assert.equal(restored.height, '100%');
    assert.equal(restored['align-self'], 'stretch');
  }
});

test('placed socialArea without rows uses the remaining header rows', () => {
  const defaults = renderSocialHeader({ socialArea: { row: 5 } });
  assert.match(defaults.social.getAttribute('style') || '', /--rs:4/);
  const tall = renderSocialHeader({ socialArea: { row: 5 }, rows: 10 });
  assert.match(tall.social.getAttribute('style') || '', /--rs:6/);
  const fromStart = renderSocialHeader({ socialArea: { col: 97 } });
  assert.match(fromStart.social.getAttribute('style') || '', /--rs:8/);
});

test('unplaced header social keeps .nav__social size; phone hides header social and shows .mmenu__foot icons', () => {
  const css = chromeCss();
  const above = chromeRules(css, false);
  const phone = chromeRules(css, true);
  for (const state of [
    { htmlClass: 'js', fit: true },
    { htmlClass: 'js', collapsed: true },
  ]) {
    const placed = renderSocialHeader({ ...state, socialArea: placedSocialArea });
    const unplaced = renderSocialHeader(state);
    assert.equal(unplaced.social.hasAttribute('data-placed'), false);
    assert.doesNotMatch(unplaced.social.getAttribute('style') || '', /--rs:/);
    const icon = unplaced.social.querySelector('.nav__social');
    const mark = unplaced.social.querySelector('.social-icon');
    assert.equal(matchedStyle(icon, above).height, '36px');
    assert.equal(matchedStyle(mark, above).width, '16px');
    assert.equal(matchedStyle(mark, above).height, '16px');
    assert.notEqual(matchedStyle(placed.social, above).display, 'none');
    assert.notEqual(matchedStyle(unplaced.social, above).display, 'none');
  }
  for (const socialArea of [placedSocialArea, undefined]) {
    const env = renderSocialHeader({ htmlClass: 'js', collapsed: true, socialArea });
    assert.equal(matchedStyle(env.social, phone).display, 'none');
    const foot = [...env.document.querySelectorAll('.mmenu__foot .nav__social')];
    assert.equal(foot.length, 3);
    assert.notEqual(matchedStyle(env.document.querySelector('.mmenu__foot'), phone).display, 'none');
  }
});

test('mobile submenu button toggles aria-expanded and .mmenu__sub visibility', async () => {
  const { document, window } = setupMenuDom();
  const { initMenu } = await import('../../src/client/modules/menu.js');
  initMenu();

  const toggle = document.querySelector('[data-mmenu-toggle]');
  const sub = document.getElementById(toggle.getAttribute('aria-controls'));
  assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  assert.equal(sub.hidden, true);

  toggle.dispatchEvent(new window.Event('click', { bubbles: true }));
  assert.equal(toggle.getAttribute('aria-expanded'), 'true');
  assert.equal(sub.hidden, false);

  toggle.dispatchEvent(new window.Event('click', { bubbles: true }));
  assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  assert.equal(sub.hidden, true);
});
