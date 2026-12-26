import { widgetType } from '../../widgets/index.js';
import { splitEdit, isExternal } from '../../render/helpers.js';
import { isSegments } from '../../render/layout/segments.js';
import { get } from '../lib/pointer.js';

const WIDGET = /^\/(?:sections\/([^/]+)|items\/\d+\/[^/]+)\/widgets\/([^/]+)\/([^/]+)/;

export const settingOf = (widget, key) =>
  widgetType(widget?.type)?.settings?.find((f) => f?.key === key);

const configOf = (widget, key) =>
  widgetType(widget?.type)?.config?.find((c) => c?.key === key);

export function settingAt(store, edit) {
  const { file, ptr } = splitEdit(String(edit || ''));
  const m = WIDGET.exec(ptr || '');
  if (!m) return undefined;
  const widget = m[1]
    ? get(store?.current?.[file], `/sections/${m[1]}/widgets/${m[2]}`)
    : get(store?.current?.[file], ptr.replace(/\/[^/]+$/, ''));
  return settingOf(widget, m[3]);
}

function ownElements(node, on) {
  if (node.matches?.(on)) return [node];
  return [...node.querySelectorAll(on)].filter((el) => {
    const outer = el.parentElement?.closest(on);
    return !outer || !node.contains(outer);
  });
}

function setLink(el, url) {
  const tag = url ? 'a' : 'span';
  let node = el;
  let changed = false;
  if (el.localName !== tag) {
    node = el.ownerDocument.createElement(tag);
    for (const attr of el.attributes) {
      if (attr.name !== 'href' && attr.name !== 'target' && attr.name !== 'rel') {
        node.setAttribute(attr.name, attr.value);
      }
    }
    node.append(...el.childNodes);
    el.replaceWith(node);
    changed = true;
  }
  const want = url
    ? { href: url, ...(isExternal(url) ? { target: '_blank', rel: 'noopener' } : {}) }
    : {};
  for (const name of ['href', 'target', 'rel']) {
    const value = want[name] ?? null;
    if (node.getAttribute(name) === value) continue;
    if (value === null) node.removeAttribute(name);
    else node.setAttribute(name, value);
    changed = true;
  }
  return changed;
}

export function configStep(node, widget, key, { href } = {}) {
  const inPlace = configOf(widget, key)?.inPlace;
  if (!inPlace?.on || (!inPlace.var && !inPlace.class && !inPlace.classes && !inPlace.href))
    return null;
  const els = ownElements(node, inPlace.on);
  if (els.length !== 1) return null;
  const config = widget.config || {};
  const [el] = els;
  if (inPlace.href) {
    if (!href || isSegments(config[key])) return null;
    return () => setLink(el, href(config[key]));
  }
  const value = inPlace.value ? inPlace.value(config) : config[key];
  return () => {
    const was = el.className + '|' + el.style.cssText;
    if (inPlace.var) {
      if (value === undefined || value === null || value === '')
        el.style.removeProperty(inPlace.var);
      else el.style.setProperty(inPlace.var, String(value));
    }
    if (inPlace.class) el.classList.toggle(inPlace.class, value === inPlace.when);
    for (const [cls, when] of inPlace.classes || []) el.classList.toggle(cls, value === when);
    return el.className + '|' + el.style.cssText !== was;
  };
}

export function applyConfig(node, widget, { href } = {}) {
  let changed = false;
  for (const entry of widgetType(widget?.type)?.config || []) {
    if (!entry.inPlace) continue;
    const step = configStep(node, widget, entry.key, { href });
    if (!step) continue;
    if (step()) changed = true;
  }
  return changed;
}
