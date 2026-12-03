/**
 * What a widget's fields declare the editor can update in the preview itself (the widget
 * format, src/widgets/index.js): a setting's `blank: 'keep'` and `inPlace: { after }`, a
 * config entry's `inPlace: { on, var | class, when?, value? } | { on, href: true }`. The editor holds no widget's
 * name: it does what the field declares, else the widget renders again (layout-sync.js
 * patchTexts, preview-runtime.js patchText).
 */
import { widgetType } from '../widgets/index.js';
import { splitEdit, isExternal } from '../render/helpers.js';
import { isElements } from '../render/layout/elements.js';

const WIDGET = /^\/sections\/(\d+)\/widgets\/(\d+)\/([^/]+)/;

/** A widget's setting (its first key: "title" of title, "fields" of fields/0/label), or undefined. */
export const settingOf = (widget, key) =>
  widgetType(widget?.type)?.settings?.find((f) => f?.key === key);

/** A widget's config entry, or undefined. */
export const configOf = (widget, key) =>
  widgetType(widget?.type)?.config?.find((c) => c?.key === key);

/**
 * The setting a [data-edit] reference ("pages/index.json#/sections/0/widgets/1/title") edits,
 * found through the store's widget, or undefined (not a widget's, or no such setting).
 */
export function settingAt(store, edit) {
  const { file, ptr } = splitEdit(String(edit || ''));
  const m = WIDGET.exec(ptr || '');
  if (!m) return undefined;
  const widget = store?.current?.[file]?.sections?.[Number(m[1])]?.widgets?.[Number(m[2])];
  return settingOf(widget, m[3]);
}

/**
 * The element(s) `on` names in the widget element `node`: its own, not a nested widget's or
 * list's (an element matching `on` inside another one).
 */
export function ownElements(node, on) {
  return [...node.querySelectorAll(on)].filter((el) => {
    const outer = el.parentElement?.closest(on);
    return !outer || !node.contains(outer);
  });
}

/**
 * The link element `el` (an <a>, or a <span> where there is no link: a Button without one) shows
 * `url` as render() writes it: a link to it (a new tab for another site), a span when none.
 * True when that changed it.
 */
function setLink(el, url) {
  const tag = url ? 'a' : 'span';
  let node = el;
  let changed = false;
  if (el.localName !== tag) {
    node = el.ownerDocument.createElement(tag);
    node.className = el.className;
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

/**
 * A config value's `inPlace` declaration applied to the widget element `node` (config: the
 * widget's config now): a CSS variable set (removed for '', null or undefined), a class
 * toggled (on when the value is `when`) or a link set (`href`: the value is the widget's link,
 * `href(link)` from the options is its URL; a link bound to an item's property can't: the render
 * fills it). A function to run (true when it changed the element), or null when it can't (no
 * `inPlace`, or not exactly one element).
 */
export function configStep(node, widget, key, { href } = {}) {
  const inPlace = configOf(widget, key)?.inPlace;
  if (!inPlace?.on || (!inPlace.var && !inPlace.class && !inPlace.href)) return null;
  const els = ownElements(node, inPlace.on);
  if (els.length !== 1) return null;
  const config = widget.config || {};
  const [el] = els;
  if (inPlace.href) {
    if (!href || isElements(config[key])) return null;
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
    return el.className + '|' + el.style.cssText !== was;
  };
}

/**
 * Every `inPlace` config value of `widget` written into its element `node` (what an undo, a
 * redo or a rebase leaves behind: no typed edit says which). True when something changed.
 */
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
