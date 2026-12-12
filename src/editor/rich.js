import { MARKS, PLACEHOLDER, lineLength, ownLink, renderBody, tidyBody } from '../render/text.js';
import { isDraftHref, isSafeHref } from '../render/hrefs.js';
import { knownName } from '../render/layout/segments.js';

const LINE = '[data-line]';
const isChip = (n) => n.nodeType === 1 && n.dataset.property !== undefined;

export function readBody(root) {
  const lines = [];
  const lineEls = [...root.children].filter((n) => n.matches(LINE));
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
 * Text typed over a selection of several lines (Ctrl+A, a drag across lines): the one line left
 * (at `line` of `after`, typeOver's result for `body`) takes the style of the line the caret was
 * on when the selection was made (`caretLine`, with its list and fit), or becomes a paragraph
 * when there was no caret line (a selection dragged across lines with the mouse) or that line
 * is gone. Returns the body.
 */
export function styleAfterReplace(body, after, line, caretLine) {
  const kept = Number.isInteger(caretLine) ? body?.[caretLine] : null;
  const target = after?.[line];
  if (!target) return after;
  const rest = { ...target };
  delete rest.style;
  delete rest.list;
  delete rest.fit;
  const styled = kept
    ? {
        ...rest,
        style: kept.style,
        ...(kept.list ? { list: kept.list } : {}),
        ...(kept.fit === true ? { fit: true } : {}),
      }
    : { ...rest, style: 'paragraph' };
  return after.map((l, i) => (i === line ? styled : l));
}

const linesOf = (root) => [...root.children].filter((n) => n.matches(LINE));

function lengthOf(n) {
  if (n.nodeType === 3) return n.textContent.replace(/\u200b/g, '').length;
  if (n.nodeType !== 1) return 0;
  if (isChip(n)) return 1;
  if (n.tagName === 'BR') return n.nextSibling || !n.parentElement?.matches(LINE) ? 1 : 0;
  let len = 0;
  for (const c of n.childNodes) len += lengthOf(c);
  return len;
}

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
  if (lineEl === node) {
    for (let k = 0; k < offset && k < node.childNodes.length; k++)
      at += lengthOf(node.childNodes[k]);
    return { line, at };
  }
  for (const c of lineEl.childNodes) walk(c);
  return { line, at };
}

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
  const kids = [...lineEl.childNodes];
  const last = kids.at(-1);
  const placeholder = last?.nodeName === 'BR' && lengthOf(last) === 0;
  return [lineEl, kids.length - (placeholder ? 1 : 0)];
}

export function selectionOf(root, win) {
  const sel = win.getSelection();
  if (!sel || !sel.rangeCount || !root.contains(sel.anchorNode)) return null;
  const from = posOf(root, sel.anchorNode, sel.anchorOffset);
  const to = posOf(root, sel.focusNode, sel.focusOffset);
  return from && to ? { from, to } : null;
}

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

export function renderEditing(root, body) {
  const names = root.dataset.names === undefined ? null : new Set(root.dataset.names.split(' '));
  // the data sets a token can name (the Text widget's data-sets: their item ids and fields)
  const sets = JSON.parse(root.dataset.sets || '{}');
  const scope = {
    sources: Object.fromEntries(
      Object.entries(sets).map(([k, s]) => [k, s.ids.map((id) => ({ id }))]),
    ),
    keysOfSet: (set) => new Set(sets[set]?.keys),
  };
  root.innerHTML = renderBody(body, {
    editing: true,
    known: names && ((n) => (n.includes('.') ? knownName(n, scope) : names.has(n))),
    placeholder: PLACEHOLDER,
  });
}

export const isCaret = (s) => !!s && s.from.line === s.to.line && s.from.at === s.to.at;

export function oneLineSelection(sel, body) {
  if (!sel || !Array.isArray(body)) return null;
  const [a, b] =
    sel.from.line < sel.to.line || (sel.from.line === sel.to.line && sel.from.at <= sel.to.at)
      ? [sel.from, sel.to]
      : [sel.to, sel.from];
  if (b.line !== a.line + 1 || b.at !== 0 || !body[a.line]) return null;
  return { from: a, to: { line: a.line, at: lineLength(body[a.line]) } };
}
