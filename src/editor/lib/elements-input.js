/**
 * The DOM side of ElementsInput.svelte (a text field with property chips: src/render/layout/elements.js):
 * render a value as text and chips, read it back, turn a typed {name} into a chip.
 */
import { esc } from '../../render/helpers.js';
import { isPropertyElement, isElements, elementLabel } from '../../render/layout/elements.js';

const unknown = (names, name) => !!names && !names.has(name);

/** A property's chip: {name}; a name not in `names` a warning chip. */
export const chipHtml = (p, names) => {
  // an outer item's property ({ of: "parent" }, a nested List's): {parent: title}, never a warning
  const parent = p.of === 'parent';
  const bad = !parent && unknown(names, p.property);
  return `<span class="pin__chip${bad ? ' is-unknown' : ''}" data-property="${esc(p.property)}"${p.format ? ` data-format="${esc(p.format)}"` : ''}${parent ? ' data-of="parent"' : ''} contenteditable="false"${bad ? ` title="No property or source “${esc(p.property)}”"` : ''}>${esc(elementLabel(p))}</span>`;
};

/** A chip's name as the + Property menu and typing give it: "title", or "parent:title". */
export const elementOfName = (name) =>
  /^parent:\s*/.test(name)
    ? { property: name.replace(/^parent:\s*/, ''), of: 'parent' }
    : { property: name };

// elements, a text line's runs with no property ([{ t: "Placeholder" }]) or a string
const elementsOf = (v) =>
  isElements(v)
    ? v
    : Array.isArray(v)
      ? v.filter((p) => isPropertyElement(p) || typeof p?.t === 'string')
      : typeof v === 'string' && v
        ? [{ t: v }]
        : [];

/** A value (a string or elements) rendered into `el`. */
export function renderElements(el, v, names) {
  el.innerHTML = elementsOf(v)
    .map((p) => (isPropertyElement(p) ? chipHtml(p, names) : esc(p.t).replace(/\n/g, '<br>')))
    .join('');
}

/** `el` read back: elements, or a string when it holds no property. */
export function readElements(el) {
  const out = [];
  const text = (t) => {
    const z = out.at(-1);
    if (z && 't' in z) z.t += t;
    else if (t) out.push({ t });
  };
  const walk = (n) => {
    if (n.nodeType === 3) return text(n.textContent.replace(/\u00a0/g, ' '));
    if (n.nodeType !== 1) return;
    if (n.dataset.property !== undefined)
      return out.push({
        property: n.dataset.property,
        ...(n.dataset.format ? { format: n.dataset.format } : {}),
        ...(n.dataset.of === 'parent' ? { of: 'parent' } : {}),
      });
    if (n.tagName === 'BR') return n.nextSibling ? text('\n') : undefined;
    if (n.tagName === 'DIV' && n.previousSibling) text('\n');
    n.childNodes.forEach(walk);
  };
  el.childNodes.forEach(walk);
  return out.some(isPropertyElement) ? out : out.map((p) => p.t).join('');
}

const chipNode = (doc, name, names) => {
  const tmp = doc.createElement('span');
  tmp.innerHTML = chipHtml(elementOfName(name), names);
  return tmp.firstChild;
};

/**
 * `}` just typed in `el`: {name} before the caret a chip, {{name} the text "{name}", `}}` one
 * literal `}`.
 */
export function typedChip(el, names) {
  const doc = el.ownerDocument;
  const sel = doc.getSelection();
  const node = sel?.anchorNode;
  if (!sel?.isCollapsed || node?.nodeType !== 3 || !el.contains(node)) return false;
  const before = node.textContent.slice(0, sel.anchorOffset);
  if (before.endsWith('}}')) {
    const at = sel.anchorOffset - 1;
    node.textContent = node.textContent.slice(0, at) + node.textContent.slice(at + 1);
    const r = doc.createRange();
    r.setStart(node, at);
    sel.removeAllRanges();
    sel.addRange(r);
    return true;
  }
  const m = before.match(/(\{+)((?:parent:\s*)?[\w-]+)\}$/);
  if (!m) return false;
  const braces = m[1].length;
  const start = sel.anchorOffset - m[0].length;
  const lit = '{'.repeat(Math.floor(braces / 2));
  const rest = node.splitText(sel.anchorOffset);
  node.textContent = node.textContent.slice(0, start) + lit;
  const r = doc.createRange();
  if (braces % 2) {
    const chip = chipNode(doc, m[2], names);
    rest.before(chip);
    r.setStartAfter(chip);
  } else {
    node.textContent += `${m[2]}}`;
    r.setStart(node, node.textContent.length);
  }
  sel.removeAllRanges();
  sel.addRange(r);
  return true;
}

/** A property's chip put in at `range` (in `el`), else at its end. */
export function insertChip(el, range, name, names) {
  const chip = chipNode(el.ownerDocument, name, names);
  if (range && el.contains(range.startContainer)) {
    range.deleteContents();
    range.insertNode(chip);
  } else el.append(chip);
}
