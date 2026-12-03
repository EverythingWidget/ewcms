/**
 * The Text widget's inline editor (src/render/text.js has the model): a lean contenteditable
 * over the widget's rendered lines in the preview. Typing is the browser's; after each input
 * the lines are read back into the model (readBody). Everything else (a line's style, bold,
 * italic, a link, a property chip, Enter; `{name}` typed: text.js typedProperty) is an edit of the model (text.js), after
 * which the lines are rendered again and the selection put back where it was, by model
 * position ({ line, at }: a chip counts as one, a line break as one).
 *
 * The DOM it reads: one element per line ([data-line="<style>"], a list item's [data-list]:
 * flat, never a <ul>, so a position is still { line, at }) under the body; in a line
 * text, <br> (a line break), <strong>/<b>, <em>/<i>, <a data-ts-link> and the chips
 * ([data-property]: atomic, contenteditable=false). Anything else the browser
 * makes (a pasted <div>, a <span style>) is read as its text, so the model stays clean.
 */
import { MARKS, PLACEHOLDER, lineLength, ownLink, renderBody, tidyBody } from '../render/text.js';
import { isDraftHref, isSafeHref } from '../render/hrefs.js';

const LINE = '[data-line]';
const isChip = (n) => n.nodeType === 1 && n.dataset.property !== undefined;

/** The model of a rendered (and typed into) body element. */
export function readBody(root) {
  const lines = [];
  const lineEls = [...root.children].filter((n) => n.matches(LINE));
  // (text typed outside any line, the browser's: a paragraph)
  const els = lineEls.length ? [...root.childNodes] : [root];
  let loose = null;
  for (const n of els) {
    if (n.nodeType === 1 && n.matches(LINE)) {
      loose = null;
      const list = n.dataset.list ? { list: n.dataset.list } : {};
      const fit = n.dataset.fit !== undefined ? { fit: true } : {};
      lines.push({ style: n.dataset.line, ...list, ...fit, text: readRuns(n) });
    } else if (n !== root && (n.nodeType === 3 ? n.textContent : true)) {
      if (n.nodeType === 1 && n.tagName === 'BR') continue;
      if (!loose) lines.push((loose = { style: 'paragraph', text: [] }));
      loose.text.push(...readRuns(n, [], null, true));
    } else if (n === root) lines.push({ style: 'paragraph', text: readRuns(root) });
  }
  return tidyBody(lines);
}

function readRuns(node, marks = [], link = null, self = false) {
  const out = [];
  const walk = (n, m, l) => {
    if (n.nodeType === 3) {
      const t = n.textContent.replace(/\u00a0/g, ' ').replace(/\u200b/g, '');
      if (t) out.push({ t, ...(m.length ? { marks: [...m] } : {}), ...(l ? { link: l } : {}) });
      return;
    }
    if (n.nodeType !== 1) return;
    if (isChip(n)) {
      out.push({
        property: n.dataset.property,
        ...(n.dataset.format ? { format: n.dataset.format } : {}),
        ...(n.dataset.of === 'parent' ? { of: 'parent' } : {}),
      });
      return;
    }
    if (n.tagName === 'BR') {
      // a line's last <br> is the browser's placeholder, not a line break
      if (n.nextSibling || n.parentNode !== node)
        out.push({ t: '\n', ...(m.length ? { marks: [...m] } : {}) });
      return;
    }
    const tag = n.tagName;
    const next = [...m];
    if ((tag === 'STRONG' || tag === 'B') && !next.includes('b')) next.push('b');
    if ((tag === 'EM' || tag === 'I') && !next.includes('i')) next.push('i');
    let nl = l;
    if (tag === 'A') {
      // our own links carry theirs; one the browser made: its href (getAttribute, never the
      // resolved a.href), when it is a safe one and not the editor's own preview address
      const href = (n.getAttribute('href') || '').trim();
      nl = ownLink(n) || (href && isSafeHref(href) && !isDraftHref(href) ? { href } : null);
    }
    for (const c of n.childNodes) walk(c, next, nl);
  };
  if (self) walk(node, marks, link);
  else for (const c of node.childNodes) walk(c, marks, link);
  return out.map((r) => (r.marks ? { ...r, marks: MARKS.filter((x) => r.marks.includes(x)) } : r));
}

/**
 * What Ctrl+A selects in a Text widget: first the caret's line (all of it, like a triple
 * click), so typing over it keeps its style (a Title stays a Title); null when that line is
 * selected already (or the text has one line, or the selection spans lines): the browser's
 * select all, every line.
 */
export function lineToSelect(sel, body) {
  if (!sel || !Array.isArray(body) || body.length < 2) return null;
  if (sel.from.line !== sel.to.line || !body[sel.to.line]) return null;
  const len = lineLength(body[sel.to.line]);
  const [a, b] = sel.from.at <= sel.to.at ? [sel.from.at, sel.to.at] : [sel.to.at, sel.from.at];
  if (a === 0 && b === len) return null;
  return { from: { line: sel.to.line, at: 0 }, to: { line: sel.to.line, at: len } };
}

/** The line elements of a body element. */
const linesOf = (root) => [...root.children].filter((n) => n.matches(LINE));

/** The length a node adds to its line. */
function lengthOf(n) {
  if (n.nodeType === 3) return n.textContent.replace(/\u200b/g, '').length;
  if (n.nodeType !== 1) return 0;
  if (isChip(n)) return 1;
  if (n.tagName === 'BR') return n.nextSibling || !n.parentElement?.matches(LINE) ? 1 : 0;
  let len = 0;
  for (const c of n.childNodes) len += lengthOf(c);
  return len;
}

/** A DOM point (node, offset) inside `root` as a model position, or null. */
export function posOf(root, node, offset) {
  const lines = linesOf(root);
  const lineEl = (node.nodeType === 1 ? node : node.parentElement)?.closest(LINE);
  const line = lines.indexOf(lineEl);
  if (line < 0) {
    if (node === root) {
      const i = Math.min(offset, lines.length - 1);
      return i < 0 ? null : { line: i, at: offset >= lines.length ? lengthOf(lines[i]) : 0 };
    }
    return null;
  }
  let at = 0;
  let found = false;
  const walk = (n) => {
    if (found) return;
    if (n === node) {
      if (n.nodeType === 3) at += Math.min(offset, n.textContent.length);
      else
        for (let k = 0; k < offset && k < n.childNodes.length; k++) at += lengthOf(n.childNodes[k]);
      found = true;
      return;
    }
    if (n.nodeType === 1 && isChip(n)) {
      // inside a chip: its end
      if (n.contains(node)) {
        at += 1;
        found = true;
        return;
      }
      at += lengthOf(n);
      return;
    }
    if (n.nodeType === 3 || n.tagName === 'BR') {
      at += lengthOf(n);
      return;
    }
    for (const c of n.childNodes) walk(c);
  };
  // the point is the line element itself (a triple click's end: the next line, offset 0): its
  // first `offset` children (walking them all gave the line's end)
  if (lineEl === node) {
    for (let k = 0; k < offset && k < node.childNodes.length; k++)
      at += lengthOf(node.childNodes[k]);
    return { line, at };
  }
  for (const c of lineEl.childNodes) walk(c);
  return { line, at };
}

/** A model position as a DOM point [node, offset] in `root`. */
export function pointOf(root, pos) {
  const lines = linesOf(root);
  const lineEl = lines[Math.max(0, Math.min(pos.line, lines.length - 1))];
  if (!lineEl) return [root, 0];
  let left = pos.at;
  let point = null;
  const walk = (n) => {
    if (point) return;
    if (n.nodeType === 3) {
      const len = n.textContent.length;
      if (left <= len) point = [n, left];
      else left -= len;
      return;
    }
    if (n.nodeType !== 1) return;
    if (isChip(n) || n.tagName === 'BR') {
      const len = lengthOf(n);
      if (left === 0) point = [n.parentNode, [...n.parentNode.childNodes].indexOf(n)];
      else if (left <= len) point = [n.parentNode, [...n.parentNode.childNodes].indexOf(n) + 1];
      else left -= len;
      if (point && left > 0) left = 0;
      return;
    }
    for (const c of n.childNodes) walk(c);
  };
  for (const c of lineEl.childNodes) walk(c);
  if (point) return point;
  // the line's end (before its placeholder <br>, the browser's in an empty line)
  const kids = [...lineEl.childNodes];
  const last = kids.at(-1);
  const placeholder = last?.nodeName === 'BR' && lengthOf(last) === 0;
  return [lineEl, kids.length - (placeholder ? 1 : 0)];
}

/** The selection in `root` as model positions { from, to } (from: the anchor), or null. */
export function selectionOf(root, win) {
  const sel = win.getSelection();
  if (!sel || !sel.rangeCount || !root.contains(sel.anchorNode)) return null;
  const from = posOf(root, sel.anchorNode, sel.anchorOffset);
  const to = posOf(root, sel.focusNode, sel.focusOffset);
  return from && to ? { from, to } : null;
}

/** Put the selection at model positions. */
export function select(root, win, { from, to }) {
  const sel = win.getSelection();
  const [an, ao] = pointOf(root, from);
  const [fn, fo] = pointOf(root, to);
  try {
    sel.setBaseAndExtent(an, ao, fn, fo);
  } catch {
    /* a point the DOM changed under us */
  }
}

/**
 * The lines rendered again for editing (chips show {name}; a name that isn't in the body's
 * data-names, the widget's properties and the sources, is marked unknown).
 */
export function renderEditing(root, body) {
  const names = root.dataset.names === undefined ? null : new Set(root.dataset.names.split(' '));
  root.innerHTML = renderBody(body, {
    editing: true,
    known: names && ((n) => names.has(n)),
    placeholder: PLACEHOLDER,
  });
}

/** Is a selection collapsed (a caret)? */
export const isCaret = (s) => !!s && s.from.line === s.to.line && s.from.at === s.to.at;

/**
 * A triple click's selection kept to its line: the browser selects a paragraph up to the start
 * of the next one ({ line + 1, at: 0 }), so typing over it merged the two lines and took the
 * other's style. Returns that selection ending at its own line's end, or null (anything else).
 */
export function oneLineSelection(sel, body) {
  if (!sel || !Array.isArray(body)) return null;
  const [a, b] =
    sel.from.line < sel.to.line || (sel.from.line === sel.to.line && sel.from.at <= sel.to.at)
      ? [sel.from, sel.to]
      : [sel.to, sel.from];
  if (b.line !== a.line + 1 || b.at !== 0 || !body[a.line]) return null;
  return { from: a, to: { line: a.line, at: lineLength(body[a.line]) } };
}
