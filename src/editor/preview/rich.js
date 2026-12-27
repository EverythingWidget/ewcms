import { MARKS, PLACEHOLDER, lineLength, ownLink, renderBody, tidyBody } from '../../render/text.js';
import { isDraftHref, isSafeHref } from '../../render/hrefs.js';
import { knownName } from '../../render/layout/segments.js';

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
      const indent = n.dataset.indent ? { indent: Number(n.dataset.indent) } : {};
      const quote = n.dataset.quote !== undefined ? { quote: true } : {};
      const fit = n.dataset.fit !== undefined ? { fit: true } : {};
      const align = n.dataset.align ? { align: n.dataset.align } : {};
      lines.push({
        style: n.dataset.line,
        ...list,
        ...indent,
        ...quote,
        ...fit,
        ...align,
        text: readRuns(n),
      });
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
      if (n.nextSibling || n.parentNode !== node)
        out.push({ t: '\n', ...(m.length ? { marks: [...m] } : {}) });
      return;
    }
    const tag = n.tagName;
    const next = [...m];
    if ((tag === 'STRONG' || tag === 'B') && !next.includes('b')) next.push('b');
    if ((tag === 'EM' || tag === 'I') && !next.includes('i')) next.push('i');
    if ((tag === 'S' || tag === 'DEL' || tag === 'STRIKE') && !next.includes('s')) next.push('s');
    let nl = l;
    if (tag === 'A') {
      const href = (n.getAttribute('href') || '').trim();
      nl =
        ownLink(n) ||
        (href && isSafeHref(href) && !isDraftHref(href)
          ? n.getAttribute('target') === '_blank'
            ? { href, newTab: true }
            : { href }
          : null);
    }
    for (const c of n.childNodes) walk(c, next, nl);
  };
  if (self) walk(node, marks, link);
  else for (const c of node.childNodes) walk(c, marks, link);
  return out.map((r) => (r.marks ? { ...r, marks: MARKS.filter((x) => r.marks.includes(x)) } : r));
}

export function styleAfterReplace(body, after, line, caretLine) {
  const kept = Number.isInteger(caretLine) ? body?.[caretLine] : null;
  const target = after?.[line];
  if (!target) return after;
  const rest = { ...target };
  delete rest.style;
  delete rest.list;
  delete rest.indent;
  delete rest.quote;
  delete rest.fit;
  delete rest.align;
  const styled = kept
    ? {
        ...rest,
        style: kept.style,
        ...(kept.list ? { list: kept.list } : {}),
        ...(kept.list && kept.indent ? { indent: kept.indent } : {}),
        ...(kept.quote === true && !kept.list ? { quote: true } : {}),
        ...(kept.fit === true ? { fit: true } : {}),
        ...(kept.align ? { align: kept.align } : {}),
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
  const sel = win?.getSelection?.();
  if (!sel || !sel.rangeCount || !root.contains(sel.anchorNode)) return null;
  const from = posOf(root, sel.anchorNode, sel.anchorOffset);
  const to = posOf(root, sel.focusNode, sel.focusOffset);
  return from && to ? { from, to } : null;
}

export function select(root, win, { from, to }) {
  const sel = win?.getSelection?.();
  if (!sel) return;
  const [an, ao] = pointOf(root, from);
  const [fn, fo] = pointOf(root, to);
  try {
    sel.setBaseAndExtent(an, ao, fn, fo);
  } catch {
    return;
  }
}

export function renderEditing(root, body, tokens = null) {
  const names = tokens ? new Set(tokens.names) : null;
  const sets = tokens?.sets || {};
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
