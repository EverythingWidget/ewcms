import {
  widgetClass,
  widgetLinks,
  widgetVars,
  sectionAnchor,
  sectionClass,
  sectionVars,
} from '../../render/layout/index.js';
import { renderKeyOf } from '../../widgets/index.js';
import { sectionRenderKey } from '../../render/layout/background.js';
import {
  dividerClass,
  dividersOf,
  dividerVars,
  followsDivider,
  lastShownSection,
} from '../../render/layout/divider.js';
import { FOOTER, isFromRef, isSyncedRef, syncedFile, templateFile } from '../../render/content/files.js';
import { itemSectionOf } from '../lib/item-section.js';
import { get, set } from '../lib/pointer.js';
import { applyConfig, configStep, settingOf } from '../preview/widget-fields.js';

function motionOf(widget) {
  const m = widget?.motion;
  if (!m || typeof m !== 'object') return [null, null, null];
  const { animation, elements, ...timing } = m;
  const own = elements && typeof elements === 'object' ? JSON.stringify(elements) : null;
  if (typeof animation !== 'string') return [null, null, own];
  return [animation, Object.keys(timing).length ? JSON.stringify(timing) : null, own];
}

function setAttr(node, name, value) {
  if (node.getAttribute(name) === value) return false;
  if (value === null) node.removeAttribute(name);
  else node.setAttribute(name, value);
  return true;
}

const pageView = (doc) => doc?.querySelector('[data-router-view]') || null;
const footerOf = (doc) => doc?.querySelector('[data-footer]') || null;

export const previewFile = (doc) => pageView(doc)?.dataset.pageFile || '';

export const targetFile = (target, doc) =>
  target?.kind === 'page'
    ? target.file || previewFile(doc)
    : target?.kind === 'item-template'
      ? templateFile(target.id)
      : target?.kind === 'synced'
        ? syncedFile(target.id)
        : target?.id === 'footer'
          ? footerOf(doc)?.dataset.pageFile || ''
          : '';

export function setPartOpen(doc, id) {
  doc?.querySelector('[data-header]')?.toggleAttribute('data-ed-open', id === 'header');
  footerOf(doc)?.toggleAttribute('data-ed-open', id === 'footer');
}

export const syncRoots = (doc) => [pageView(doc), footerOf(doc)].filter(Boolean);

const rendered = new WeakMap();
const shapeOf = (s, at) => {
  const widgets = Array.isArray(s?.widgets) ? s.widgets : [];
  return {
    at,
    order: widgets.map((widget) => widget?.id),
    kinds: Object.fromEntries(widgets.map((widget) => [widget?.id, renderKeyOf(widget)])),
    section: sectionRenderKey(s),
  };
};
const sameShape = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const needsRender = (was, now) =>
  !was ||
  was.section !== now.section ||
  now.order.some((id) => was.kinds[id] === undefined || was.kinds[id] !== now.kinds[id]);

const sectionsIn = (view) =>
  new Map([...view.querySelectorAll('[data-sec]')].map((el) => [el.dataset.sec, el]));

const resolveSection = (store, s, at, page) => {
  const own = isSyncedRef(s) && store.current[syncedFile(s.synced)]?.sections?.[0];
  if (own) return { ...own, enabled: s.enabled };
  if (!isFromRef(s)) return s;
  const host = itemSectionOf(store, page, at);
  return host?.section
    ? { ...host.section, id: s.id, from: s.from, enabled: s.enabled }
    : { id: s.id, from: s.from, widgets: [], enabled: s.enabled };
};

export function markRendered(doc, store, view = pageView(doc)) {
  const file = view?.dataset.pageFile;
  const sections = store.current[file]?.sections;
  if (!view || !Array.isArray(sections)) return;
  const els = sectionsIn(view);
  sections.forEach((s, at) => {
    const el = els.get(s?.id);
    if (el) rendered.set(el, shapeOf(resolveSection(store, s, at, file), at));
  });
}

const NOT_TEXT = new Set([
  'layout',
  'layer',
  'size',
  'aspect',
  'motion',
  'scale',
  'config',
  'id',
  'type',
]);
const PATCHED = new Set(['text', 'multiline', 'number', 'words']);
const isText = (v) => typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v));
const blank = (v) => typeof v === 'string' && v.trim() === '';

export function patchTexts(root, store, edits, write, { layout, href } = {}) {
  const file = root?.dataset.pageFile;
  const sections = store.current[file]?.sections;
  if (!file || !Array.isArray(sections) || !edits?.length) return false;
  if (edits.some((c) => c.file !== file)) return false;
  const els = sectionsIn(root);
  const plan = [];
  let moved = false;
  const touched = new Map();
  const fieldOf = (ptr) => String(ptr || '').replace(/^\/sections\/[^/]+\/widgets\/[^/]+/, '');
  for (const c of edits) {
    const m = /^\/sections\/([^/]+)\/widgets\/([^/]+)\/([^/]+)/.exec(c.ptr);
    if (!m) return false;
    const s = get({ sections }, `/sections/${m[1]}`);
    const at = sections.indexOf(s);
    const widget = at < 0 ? undefined : get(s, `/widgets/${m[2]}`);
    const sec = els.get(s?.id);
    const node = sec && widget && sec.querySelector(`[data-widget="${widget.id}"]`);
    if (!node || node.closest('[data-sec]') !== sec) return false;
    if (m[3] === 'config') {
      const key = /^\/config\/([^/]+)/.exec(c.ptr.slice(m[0].length - '/config'.length))?.[1];
      const step = key && configStep(node, widget, key, { href });
      if (!step) return false;
      plan.push(step);
      moved = true;
    } else {
      const setting = settingOf(widget, m[3]);
      const after =
        c.after == null && setting?.blank === 'keep' && !setting.fallback ? '' : c.after;
      if (NOT_TEXT.has(m[3]) || !isText(after)) return false;
      if (blank(after) && setting?.blank !== 'keep') return false;
      const tail = fieldOf(c.ptr);
      const targets = [...node.querySelectorAll('[data-edit]')].filter((el) => {
        if (el.closest('[data-widget]') !== node) return false;
        const hash = el.dataset.edit.indexOf('#');
        return hash >= 0 && fieldOf(el.dataset.edit.slice(hash + 1)) === tail;
      });
      if (!targets.length || targets.some((el) => !PATCHED.has(el.dataset.editType || 'text')))
        return false;
      plan.push(() => targets.forEach((el) => write(el, after)));
    }
    if (!touched.has(at)) touched.set(at, []);
    touched.get(at).push(c);
  }
  for (const [at, changes] of touched) {
    const was = structuredClone(sections[at]);
    for (const c of [...changes].reverse())
      set(was, c.ptr.replace(/^\/sections\/[^/]+/, ''), c.before);
    if (!sameShape(rendered.get(els.get(sections[at].id)), shapeOf(was, at))) return false;
  }
  for (const step of plan) step();
  for (const at of touched.keys())
    rendered.set(els.get(sections[at].id), shapeOf(sections[at], at));
  if (moved) layout?.();
  return true;
}

function applyLayout(
  el,
  s,
  moved = [],
  touched = { layout: false },
  { href, divider = null } = {},
) {
  const was = el.className + '|' + el.style.cssText + el.hidden;
  el.className = sectionClass(s) + dividerClass(divider?.own, divider?.under);
  const anchor = sectionAnchor(s);
  if (anchor) el.id = anchor;
  else el.removeAttribute('id');
  const kept = ['--cell', '--frows', '--ffill']
    .map((v) => [v, el.style.getPropertyValue(v)])
    .filter(([, x]) => x)
    .map(([v, x]) => `;${v}:${x}`)
    .join('');
  el.style.cssText =
    sectionVars(s) + dividerVars(divider?.own, divider?.under, divider?.layer) + kept;
  el.hidden = s.enabled === false;
  if (el.className + '|' + el.style.cssText + el.hidden !== was) touched.layout = true;
  let remount = false;
  for (const widget of s.widgets || []) {
    const node = el.querySelector(`[data-widget="${widget?.id}"]`);
    if (!node || node.closest('[data-sec]') !== el) continue;
    const cls = widgetClass(widget);
    const wasCls = node.getAttribute('class') || '';
    const wasStyle = node.style.cssText;
    const wasHidden = node.hasAttribute('hidden');
    const ownCls = wasCls
      .split(/\s+/)
      .filter((c) => c && c !== 'wgt' && !c.startsWith('wgt--'));
    const nextCls = [...cls.split(/\s+/), ...ownCls].join(' ');
    if (wasCls !== nextCls) node.setAttribute('class', nextCls);
    const layoutVarNames = new Set([
      '--c',
      '--s',
      '--r',
      '--rs',
      '--z',
      '--ar',
      '--fit',
      '--pos',
      '--ph',
      '--pv',
      '--mc',
      '--ms',
      '--mr',
      '--mrs',
    ]);
    const kept = (node.getAttribute('style') || '')
      .split(';')
      .map((d) => d.trim())
      .filter((d) => {
        if (!d) return false;
        const prop = d.split(':')[0].trim();
        return prop && !layoutVarNames.has(prop);
      })
      .map((d) => `;${d}`)
      .join('');
    node.style.cssText = widgetVars(widget, s.widgets, true, s.flow) + kept;
    node.toggleAttribute('hidden', widget.config?.enabled === false);
    if (
      (node.getAttribute('class') || '') !== wasCls ||
      node.style.cssText !== wasStyle ||
      node.hasAttribute('hidden') !== wasHidden
    )
      touched.layout = true;
    for (const [name, value] of Object.entries(widgetLinks(widget, s.widgets)))
      if (setAttr(node, name, value)) touched.layout = true;
    if (applyConfig(node, widget, { href })) touched.layout = true;
    const [animation, options, elements] = motionOf(widget);
    if (setAttr(node, 'data-anim-elements', elements)) remount = true;
    const a = setAttr(node, 'data-motion', animation);
    if (setAttr(node, 'data-motion-options', options) || a) moved.push(node);
  }
  return remount;
}

function moveWidgets(el, was, now) {
  let removed = false;
  const own = (id) => {
    const node = el.querySelector(`[data-widget="${CSS.escape(id)}"]`);
    return node && node.closest('[data-sec]') === el ? node : null;
  };
  for (const id of was.order) {
    if (now.order.includes(id)) continue;
    const node = own(id);
    if (node) {
      node.remove();
      removed = true;
    }
  }
  return removed;
}

export function syncLayout(
  doc,
  store,
  { structure = false, root = pageView(doc), href, force = null } = {},
) {
  const view = root;
  const file = view?.dataset.pageFile;
  const sections = store.current[file]?.sections;
  if (!view || !Array.isArray(sections)) return Object.assign([], { motion: [] });
  const resolved = sections.map((s, at) => resolveSection(store, s, at, file));
  const above =
    file === FOOTER
      ? lastShownSection(
          (store.current[previewFile(doc)]?.sections || []).map((s, at) =>
            resolveSection(store, s, at, previewFile(doc)),
          ),
        )
      : null;
  const dividers = dividersOf(resolved, above);
  if (file === FOOTER)
    view.classList.toggle('site-footer--under-divider', followsDivider(above, resolved));
  const els = sectionsIn(view);
  const ids = new Set(sections.map((s) => s?.id));
  for (const [id, el] of els) if (!ids.has(id)) el.remove();

  const order = sections.map((s) => els.get(s?.id)).filter(Boolean);
  const now = [...view.querySelectorAll(':scope > [data-sec]')];
  let moved = false;
  for (const id of els.keys()) if (!ids.has(id)) moved = true;
  if (order.some((el, k) => now[k] !== el)) {
    moved = true;
    const anchor = now.at(-1)?.nextSibling ?? null;
    for (const el of order) view.insertBefore(el, anchor);
  }

  const stale = [];
  stale.motion = [];
  const touched = { layout: false };
  sections.forEach((s, at) => {
    const el = els.get(s?.id);
    const shown = resolved[at];
    if (el && applyLayout(el, shown, stale.motion, touched, { href, divider: dividers[at] }))
      stale.remount = true;
    if (!el) return stale.push(s.id);
    // `force`: the section holding this widget is rendered again whatever the snapshot says (a
    // Text being typed leaves the snapshot behind, so it can't tell that the preview is stale)
    if (force && (shown.widgets || []).some((w) => w?.id === force)) {
      rendered.set(el, shapeOf(shown, at));
      return stale.push(s.id);
    }
    if (!structure) return;
    const was = rendered.get(el);
    const now = shapeOf(shown, at);
    if (needsRender(was, now)) return stale.push(s.id);
    if (!sameShape(was, now)) {
      if (moveWidgets(el, was, now)) touched.layout = true;
      rendered.set(el, now);
    }
  });
  stale.layout = touched.layout || moved || stale.remount || stale.motion.length > 0;
  return stale;
}

export function holdScroll(doc) {
  const html = doc?.documentElement;
  const win = doc?.defaultView;
  if (!html || !win) return () => {};
  const y = win.scrollY;
  const was = { minHeight: html.style.minHeight, anchor: html.style.overflowAnchor };
  html.style.overflowAnchor = 'none';
  html.style.minHeight = `${html.scrollHeight}px`;
  return () => {
    html.style.minHeight = was.minHeight;
    if (win.scrollY !== y) win.scrollTo(0, y);
    html.style.overflowAnchor = was.anchor;
  };
}

export function swapWidget(doc, store, html, view, id) {
  const ids = Object.keys(html);
  const sections = store.current[view?.dataset.pageFile]?.sections;
  if (ids.length !== 1 || !id || !Array.isArray(sections)) return false;
  const at = sections.findIndex((s) => s?.id === ids[0]);
  const sec = sectionsIn(view).get(ids[0]);
  const sel = `[data-widget="${CSS.escape(id)}"]`;
  const old = sec?.querySelector(sel);
  if (at < 0 || !old) return false;
  const tpl = doc.createElement('template');
  tpl.innerHTML = html[ids[0]];
  const next = tpl.content.firstElementChild?.querySelector(sel);
  if (!next) return false;
  for (const k of ['--fr', '--frs']) {
    const v = old.style.getPropertyValue(k);
    if (v) next.style.setProperty(k, v);
  }
  old.replaceWith(next);
  rendered.set(sec, shapeOf(sections[at], at));
  return true;
}

export function swapSections(doc, store, html, view = pageView(doc)) {
  const els = sectionsIn(view);
  const sections = store.current[view?.dataset.pageFile]?.sections;
  if (!Array.isArray(sections)) {
    for (const [id, markup] of Object.entries(html)) {
      const tpl = doc.createElement('template');
      tpl.innerHTML = markup;
      const next = tpl.content.firstElementChild;
      if (next) els.get(id)?.replaceWith(next);
    }
    return;
  }
  let prev = null;
  sections.forEach((s, at) => {
    let el = els.get(s.id);
    if (html[s.id] !== undefined) {
      const tpl = doc.createElement('template');
      tpl.innerHTML = html[s.id];
      const next = tpl.content.firstElementChild;
      if (el) el.replaceWith(next);
      else if (prev) prev.after(next);
      else view.prepend(next);
      el = next;
      rendered.set(el, shapeOf(s, at));
    }
    if (el) prev = el;
  });
}
