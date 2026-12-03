/**
 * Rich text: the Text widget's body (src/widgets/text/index.js), a list of lines, each in one
 * of the site's text styles (TEXT_STYLES, ./layout/type.js), its text a list of runs:
 *
 *   "body": [
 *     { "style": "label", "text": [{ "t": "Photography" }] },
 *     { "style": "title", "text": [{ "t": "People " }, { "property": "people" }] },
 *     { "style": "paragraph", "text": [
 *       { "t": "Portraits, " }, { "t": "mostly", "marks": ["i"] },
 *       { "t": " natural light. " }, { "t": "Contact", "link": { "page": "pag-k2x9" } },
 *       { "property": "name", "format": "by {value}" } ] }
 *   ]
 *
 * A run is one of:
 *   { t, marks?, link? }   text ("\n" a line break), marks: 'b' bold, 'i' italic, a link (a
 *                          page, an item or a URL: ./hrefs.js)
 *   { property, format? }  a property element (./layout/elements.js): a property of the item the widget
 *                          shows (its source: ./layout/source.js) or a source's list (its
 *                          length: "people"), filled in when the page is built; format
 *                          "{value} photos"
 * A line can be a list item: "list": "bullet" | "number" (its style stays). On the site the lines
 * of one run of the same list are one <ul> / <ol> of <li>s (each with its style's class); while
 * edited every line stays one element (rich.js maps the caret by them), [data-list] on it, its
 * marker drawn by the CSS (src/client/styles/_text.scss) either way.
 * A line can fill the widget's width: "fit": true (the toolbar's Full-width line), with any style; on
 * the page [data-fit], sized by src/client/modules/fit.js (its own --tkf). The other lines keep
 * their style's size.
 * One line is one element (h1 / h2 / h3 / p) with its style's class (.ts--<style>). Every
 * value is escaped; properties are chips (data-property, labelled {name}) the editor's inline
 * editor (src/editor/rich.js) keeps whole.
 *
 * Plain functions on the model (positions: { line, at }, `at` counting a chip as one
 * character and "\n" as one) are shared with the editor: they keep a body normalised (runs
 * that look the same merged, empty text runs dropped, at least one line).
 */
import { esc } from './helpers.js';
import { isObject } from './is.js';
import { linkProblem } from './hrefs.js';

/** The styles a line can have, in the editor's picker order: [style, label, tag]. */
export const LINE_STYLES = [
  ['title', 'Title', 'h1'],
  ['heading', 'Heading', 'h2'],
  ['subheading', 'Subheading', 'h3'],
  ['statement', 'Statement', 'p'],
  ['paragraph', 'Paragraph', 'p'],
  ['label', 'Label', 'p'],
  ['small', 'Small', 'p'],
];
const STYLE_IDS = LINE_STYLES.map(([s]) => s);
export const tagOf = (style) => LINE_STYLES.find(([s]) => s === style)?.[2] || 'p';
export const styleLabel = (style) => LINE_STYLES.find(([s]) => s === style)?.[1] || style;
export const MARKS = ['b', 'i'];
/** A line's list kinds: a bulleted or a numbered list item. */
export const LISTS = ['bullet', 'number'];
const listOf = (line) => (LISTS.includes(line?.list) ? line.list : undefined);
/** Is a line fitted to the widget's width ("fit": true, the toolbar's Full-width line)? */
export const fitOf = (line) => line?.fit === true;
/** A line's own keys (style, list, fit) with new text. */
const withText = (line, text) => ({
  style: line.style,
  ...(listOf(line) ? { list: line.list } : {}),
  ...(fitOf(line) ? { fit: true } : {}),
  text,
});

const isText = (r) => isObject(r) && typeof r.t === 'string';
const isProperty = (r) => isObject(r) && typeof r.property === 'string';
/** A run's length in positions: its text's, a chip's 1. */
export const runLength = (r) => (isText(r) ? r.t.length : 1);
export const lineLength = (line) => (line?.text || []).reduce((n, r) => n + runLength(r), 0);

// ---------------------------------------------------------------- shape

/** Problems of a body (validate.js), each "body…: …". */
export function checkBody(body, key = 'body') {
  if (!Array.isArray(body)) return [`"${key}" must be a list of lines [{ style, text: [runs] }]`];
  const out = [];
  body.forEach((line, i) => {
    const at = `${key}.${i}`;
    if (!isObject(line)) return void out.push(`"${at}" must be an object { style, text }`);
    if (!STYLE_IDS.includes(line.style))
      out.push(`"${at}.style" must be one of ${STYLE_IDS.join(', ')}`);
    if (line.list !== undefined && !LISTS.includes(line.list))
      out.push(`"${at}.list" must be one of ${LISTS.join(', ')}`);
    if (line.fit !== undefined && line.fit !== true)
      out.push(`"${at}.fit" must be true (or left out: the style's size)`);
    if (!Array.isArray(line.text)) return void out.push(`"${at}.text" must be a list of runs`);
    line.text.forEach((r, j) => {
      const rat = `${at}.text.${j}`;
      if (isText(r)) {
        if (
          r.marks !== undefined &&
          !(Array.isArray(r.marks) && r.marks.every((m) => MARKS.includes(m)))
        )
          out.push(`"${rat}.marks" must be a list of ${MARKS.join(', ')}`);
        if (r.link !== undefined) {
          const bad = linkProblem(r.link);
          if (bad) out.push(`"${rat}.link": ${bad}`);
        }
      } else if (isProperty(r)) {
        if (!/^[\w-]+$/.test(r.property)) out.push(`"${rat}.property" must be a property name`);
        if (
          r.format !== undefined &&
          !(typeof r.format === 'string' && r.format.includes('{value}'))
        )
          out.push(`"${rat}.format" must be a text with {value} in it`);
      } else if (isObject(r) && isObject(r.count))
        out.push(
          `"${rat}": a count is a property now: { "property": "<source>" } shows its length`,
        );
      else if (isObject(r) && typeof r.field === 'string')
        out.push(`"${rat}": write "property" now: { "property": "${r.field}" } (not { "field" })`);
      else out.push(`"${rat}" must be { t } or { property }`);
    });
  });
  return out;
}

/** A body's plain text: its lines joined by "\n" (chips: fill(run) or ''). */
export function plainText(body, fill = () => '') {
  return (Array.isArray(body) ? body : [])
    .map((l) => (l?.text || []).map((r) => (isText(r) ? r.t : (fill(r) ?? ''))).join(''))
    .join('\n');
}

/** The plain text of the body's first line of `style` (a page's title), or undefined. */
export function lineText(body, style) {
  const line = (Array.isArray(body) ? body : []).find((l) => l?.style === style);
  if (!line || (line.text || []).some((r) => !isText(r))) return undefined;
  return (
    line.text
      .map((r) => r.t)
      .join('')
      .trim() || undefined
  );
}

/** A body from plain text: one line per paragraph (a blank line between them). */
export const bodyOf = (text, style = 'paragraph') =>
  String(text ?? '')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => ({ style, text: [{ t: p }] }));

// ---------------------------------------------------------------- render

const sameLook = (a, b) =>
  isText(a) &&
  isText(b) &&
  JSON.stringify([...(a.marks || [])].sort()) === JSON.stringify([...(b.marks || [])].sort()) &&
  JSON.stringify(a.link ?? null) === JSON.stringify(b.link ?? null);

/** What a new Text widget shows, in the editor only, until it has text (never stored). */
export const PLACEHOLDER = 'Some text.';

/** A body with no text at all: no line has a run with text or a property. */
export const isBlankBody = (body) =>
  !(Array.isArray(body) ? body : []).some((l) =>
    (Array.isArray(l?.text) ? l.text : []).some((r) => isProperty(r) || (isText(r) && r.t !== '')),
  );

/**
 * A body that is still the old default, stored as real text: one paragraph, "Some text.". New
 * Text widgets store no text (PLACEHOLDER is drawn, not saved), but those made before still do:
 * starting to edit one selects it, so typing replaces it.
 */
export const isStoredPlaceholder = (body) =>
  Array.isArray(body) &&
  body.length === 1 &&
  body[0]?.style === 'paragraph' &&
  Array.isArray(body[0].text) &&
  body[0].text.length === 1 &&
  isText(body[0].text[0]) &&
  body[0].text[0].t === PLACEHOLDER &&
  !body[0].text[0].marks?.length &&
  !body[0].text[0].link;

/**
 * Render a body. opts:
 *   value(run)  a property run's value (text, '' when it has none)
 *   href(link)  a link's URL
 *   editing     chips show what they are ({name}) and can't be typed into
 *   attrs(i)    extra attributes of line i's element (data-anim)
 *   placeholder  the editor's hint for a body with no text (data-placeholder on its first line,
 *               drawn by the preview's CSS while the line is empty; never given on the site)
 *   known(name) is a property run's name a property or a source (the editor: an unknown one's chip
 *               is marked, data-unknown)
 */
export function renderBody(
  body,
  {
    value = () => '',
    href = () => '#',
    editing = false,
    attrs = () => '',
    known = null,
    placeholder = '',
  } = {},
) {
  const lines = Array.isArray(body) && body.length ? body : [{ style: 'paragraph', text: [] }];
  let out = '';
  let open = ''; // the list being rendered (the site: its <ul> / <ol> still open)
  lines.forEach((line, i) => {
    const style = STYLE_IDS.includes(line?.style) ? line.style : 'paragraph';
    const list = listOf(line);
    const runs = (line?.text || [])
      .map((r) => renderRun(r, { value, href, editing, known }))
      .join('');
    const hint =
      i === 0 && placeholder && isBlankBody(body) ? ` data-placeholder="${esc(placeholder)}"` : '';
    const data = (list ? ` data-list="${list}"` : '') + (fitOf(line) ? ' data-fit' : '') + hint;
    // an empty line keeps its height (and a caret) with a <br>
    const inner = `class="ts ts--${style}" data-line="${style}"${data}${attrs(i, style)}>${runs || '<br>'}`;
    if (editing || !list) {
      if (open) out += `</${open}>`;
      open = '';
      const tag = tagOf(style);
      out += `<${tag} ${inner}</${tag}>`;
      return;
    }
    const tag = list === 'number' ? 'ol' : 'ul';
    if (open !== tag) {
      if (open) out += `</${open}>`;
      out += `<${tag} class="ts-list">`;
      open = tag;
    }
    out += `<li ${inner}</li>`;
  });
  return open ? `${out}</${open}>` : out;
}

function renderRun(r, { value, href, editing, known }) {
  if (isText(r)) {
    let out = esc(r.t).replace(/\n/g, '<br>');
    const marks = r.marks || [];
    if (marks.includes('i')) out = `<em>${out}</em>`;
    if (marks.includes('b')) out = `<strong>${out}</strong>`;
    if (r.link)
      // the site: just its URL (made at build time); while edited, the link itself
      // (data-ts-link: rich.js reads it back), never in the site's HTML
      out = editing
        ? `<a href="#" data-ts-link="${esc(JSON.stringify(r.link))}">${out}</a>`
        : `<a href="${esc(href(r.link))}">${out}</a>`;
    return out;
  }
  const ce = editing ? ' contenteditable="false"' : '';
  if (isProperty(r)) {
    const parent = r.of === 'parent';
    const v = editing ? (parent ? `{parent: ${r.property}}` : `{${r.property}}`) : value(r);
    if (!editing && v === '') return ''; // missing: nothing on the site
    const fmt = r.format ? ` data-format="${esc(r.format)}"` : '';
    const of = parent ? ' data-of="parent"' : '';
    const unknown = known && !parent && !known(r.property) ? ' data-unknown' : '';
    return `<span class="ts__chip" data-property="${esc(r.property)}"${fmt}${of}${unknown}${ce}>${esc(v)}</span>`;
  }
  return '';
}

// ---------------------------------------------------------------- model edits

const clone = (v) => JSON.parse(JSON.stringify(v));

/** Runs normalised: same-looking text runs merged, empty ones dropped. */
export function tidyRuns(runs) {
  const out = [];
  for (const r of runs) {
    if (isText(r)) {
      if (!r.t) continue;
      const c = { t: r.t };
      if (r.marks?.length) c.marks = MARKS.filter((m) => r.marks.includes(m));
      if (r.link) c.link = r.link;
      const last = out.at(-1);
      if (last && sameLook(last, c)) last.t += c.t;
      else out.push(c);
    } else out.push(r);
  }
  return out;
}

/** Line `i`'s runs split at `at`: [before, after]. */
function splitRuns(runs, at) {
  const a = [];
  const b = [];
  let n = 0;
  for (const r of runs) {
    const len = runLength(r);
    if (n + len <= at) a.push(r);
    else if (n >= at) b.push(r);
    else {
      a.push({ ...r, t: r.t.slice(0, at - n) });
      b.push({ ...r, t: r.t.slice(at - n) });
    }
    n += len;
  }
  return [a, b];
}

/** Positions in order (a before b). */
const ordered = (a, b) =>
  a.line < b.line || (a.line === b.line && a.at <= b.at) ? [a, b] : [b, a];

/**
 * fn(run) over the text runs between `from` and `to` (positions; a collapsed range: none),
 * the runs cut at its ends. Returns the new body.
 */
function mapRange(body, from, to, fn) {
  const [s, e] = ordered(from, to);
  const out = clone(body);
  for (let i = s.line; i <= e.line; i++) {
    const line = out[i];
    if (!line) continue;
    const len = lineLength(line);
    const a = i === s.line ? s.at : 0;
    const b = i === e.line ? e.at : len;
    if (b <= a) continue;
    const [head, rest] = splitRuns(line.text, a);
    const [mid, tail] = splitRuns(rest, b - a);
    line.text = tidyRuns([...head, ...mid.map((r) => (isText(r) ? fn(r) : r)), ...tail]);
  }
  return out;
}

/** The text runs of a range (for the toolbar: is it all bold?). */
export function runsIn(body, from, to) {
  const [s, e] = ordered(from, to);
  const got = [];
  mapRange(body, s, e, (r) => (got.push(r), r));
  return got;
}

/** Is every text of the range marked `mark`? (false for an empty range) */
export function hasMark(body, from, to, mark) {
  const runs = runsIn(body, from, to);
  return runs.length > 0 && runs.every((r) => r.marks?.includes(mark));
}

/** Mark `mark` toggled over a range: all marked already: off, else on. */
export function toggleMark(body, from, to, mark) {
  const on = !hasMark(body, from, to, mark);
  return mapRange(body, from, to, (r) => {
    const marks = new Set(r.marks || []);
    if (on) marks.add(mark);
    else marks.delete(mark);
    const { marks: _, ...rest } = r; // eslint-disable-line no-unused-vars
    return marks.size ? { ...rest, marks: [...marks] } : rest;
  });
}

/** A link over a range (null: removed). */
export function setLink(body, from, to, link) {
  return mapRange(body, from, to, (r) => {
    const { link: _, ...rest } = r; // eslint-disable-line no-unused-vars
    return link ? { ...rest, link } : rest;
  });
}

/** The link of a range's first text run, or null. */
export const linkIn = (body, from, to) => runsIn(body, from, to).find((r) => r.link)?.link ?? null;

/**
 * The whole link the caret `at` ({ line, at }) is in or at the edge of: { from, to } over its
 * runs (side by side, the same link), or null. The link box edits a link from a caret too.
 */
export function linkRangeAt(body, at) {
  const runs = body?.[at?.line]?.text || [];
  const same = (a, b) => !!a && !!b && JSON.stringify(a) === JSON.stringify(b);
  const spans = []; // [start, end, link] of each link, its runs joined
  let n = 0;
  for (const r of runs) {
    const len = runLength(r);
    const link = isText(r) ? r.link : null;
    const last = spans.at(-1);
    if (link && last && last[1] === n && same(last[2], link)) last[1] = n + len;
    else if (link) spans.push([n, n + len, link]);
    n += len;
  }
  const hit =
    spans.find(([a, b]) => a < at.at && at.at < b) ||
    spans.find(([a, b]) => a <= at.at && at.at <= b);
  return hit ? { from: { line: at.line, at: hit[0] }, to: { line: at.line, at: hit[1] } } : null;
}

/** Line `i`'s style set (the whole line: a style is a paragraph's). */
export function setStyle(body, i, style) {
  const out = clone(body.length ? body : [{ style: 'paragraph', text: [] }]);
  if (out[i] && STYLE_IDS.includes(style)) out[i].style = style;
  return out;
}

/** Line `i` fitted to the widget's width, or its style's size again (a toggle: Full-width line). */
export function toggleFit(body, i) {
  const out = clone(body.length ? body : [{ style: 'paragraph', text: [] }]);
  if (!out[i]) return out;
  if (fitOf(out[i])) delete out[i].fit;
  else out[i].fit = true;
  return out;
}

/** Lines `from`…`to` (positions) as `list` items; all of them that already: no list (a toggle). */
export function toggleList(body, from, to, list) {
  const [s, e] = ordered(from, to);
  const out = clone(body.length ? body : [{ style: 'paragraph', text: [] }]);
  const lines = out.slice(s.line, e.line + 1);
  const off = lines.every((l) => l.list === list);
  for (const l of lines) {
    if (off || !LISTS.includes(list)) delete l.list;
    else l.list = list;
  }
  return out;
}

/** Line `i` no list item any more (Backspace at its start). */
export function unlist(body, i) {
  const out = clone(body);
  if (out[i]) delete out[i].list;
  return out;
}

/**
 * Typed "- " / "* " (a bullet) or "1. " (a number) at the start of a line that is no list
 * item: the line becomes one, the marker typed taken out. { body, at } or null.
 */
export function autoList(body, pos) {
  const line = body[pos.line];
  if (!line || listOf(line) || !isText(line.text?.[0])) return null;
  const m = /^([-*]|1[.)]) /.exec(line.text[0].t);
  if (!m || pos.at !== m[0].length) return null;
  const out = clone(body);
  out[pos.line].list = m[1].startsWith('1') ? 'number' : 'bullet';
  out[pos.line].text = tidyRuns([
    { ...line.text[0], t: line.text[0].t.slice(m[0].length) },
    ...line.text.slice(1),
  ]);
  return { body: out, at: { line: pos.line, at: 0 } };
}

/**
 * A `}` just typed at `pos` closing `{name}` in a text run: that text a property chip (the same
 * run the + Property menu puts in). `{{` is a literal `{`: `{{name}` stays the text "{name}";
 * `}}` is a literal `}`: a `}` typed right after a `}` leaves one.
 * { body, at } (at: the caret after it), or null when it closes nothing.
 */
export function typedProperty(body, pos) {
  const line = body[pos.line];
  if (!line) return null;
  let n = 0;
  for (let k = 0; k < line.text.length; k++) {
    const r = line.text[k];
    const len = runLength(r);
    if (pos.at > n && pos.at <= n + len) {
      if (!isText(r)) return null;
      const before = r.t.slice(0, pos.at - n);
      const look0 = { ...(r.marks ? { marks: r.marks } : {}), ...(r.link ? { link: r.link } : {}) };
      if (before.endsWith('}}')) {
        const out = clone(body);
        const t = before.slice(0, -1) + r.t.slice(pos.at - n);
        out[pos.line] = withText(
          line,
          tidyRuns([...line.text.slice(0, k), { ...look0, t }, ...line.text.slice(k + 1)]),
        );
        return { body: out, at: { line: pos.line, at: pos.at - 1 } };
      }
      const m = before.match(/(\{+)([\w-]+)\}$/);
      if (!m) return null;
      const braces = m[1].length;
      const lit = '{'.repeat(Math.floor(braces / 2));
      const keep = before.slice(0, before.length - m[0].length);
      const look = look0;
      const after = { ...look, t: r.t.slice(pos.at - n) };
      const mid =
        braces % 2
          ? [{ ...look, t: keep + lit }, { property: m[2] }]
          : [{ ...look, t: `${keep}${lit}${m[2]}}` }];
      const out = clone(body);
      out[pos.line] = withText(
        line,
        tidyRuns([...line.text.slice(0, k), ...mid, after, ...line.text.slice(k + 1)]),
      );
      const at = n + mid.reduce((x, q) => x + runLength(q), 0);
      return { body: out, at: { line: pos.line, at } };
    }
    n += len;
  }
  return null;
}

/** A chip run (a property) put in at a position. */
export function insertRun(body, pos, run) {
  const out = clone(body.length ? body : [{ style: 'paragraph', text: [] }]);
  const line = out[Math.min(pos.line, out.length - 1)];
  const [a, b] = splitRuns(line.text, pos.at);
  line.text = tidyRuns([...a, run, ...b]);
  return out;
}

// Enter at the end of one of these starts body text (a Paragraph), not another of them
const LEAD_STYLES = new Set(['title', 'heading', 'subheading', 'statement', 'label']);

/**
 * Line `pos.line` split at `pos.at` (Enter): the new line after it. Mid-line both halves keep
 * the style; at the end of a title, heading, subheading, statement or label the new line is a
 * Paragraph (what follows a heading is text); after a paragraph or small text, the same.
 */
/** A body kept to one line (a template Text): later lines' runs follow, a space between. */
export function oneLineBody(body) {
  const lines = Array.isArray(body) && body.length ? body : [{ style: 'paragraph', text: [] }];
  if (lines.length <= 1) return lines;
  const first = clone(lines[0]);
  const rest = lines.slice(1).flatMap((l) => l?.text || []);
  first.text = tidyRuns([...(first.text || []), { t: ' ' }, ...rest]);
  return [first];
}

export function splitLine(body, pos) {
  const out = clone(body.length ? body : [{ style: 'paragraph', text: [] }]);
  const line = out[pos.line];
  if (!line) return out;
  // Enter in an empty list item ends the list: the line becomes a paragraph
  if (listOf(line) && !lineLength(line)) {
    delete line.list;
    return out;
  }
  const [a, b] = splitRuns(line.text, pos.at);
  line.text = tidyRuns(a);
  const atEnd = !tidyRuns(b).length && tidyRuns(a).length > 0;
  const style = atEnd && LEAD_STYLES.has(line.style) ? 'paragraph' : line.style;
  // a list item's next line: the next item; a fitted line split mid-line: both halves fitted
  out.splice(pos.line + 1, 0, {
    style,
    ...(listOf(line) ? { list: line.list } : {}),
    ...(fitOf(line) && style === line.style ? { fit: true } : {}),
    text: tidyRuns(b),
  });
  return out;
}

/** Lines normalised (validate-clean): a style each, tidy runs. */
export const tidyBody = (body) =>
  (Array.isArray(body) ? body : []).map((l) => ({
    style: STYLE_IDS.includes(l?.style) ? l.style : 'paragraph',
    ...(listOf(l) ? { list: l.list } : {}),
    ...(fitOf(l) ? { fit: true } : {}),
    text: tidyRuns(Array.isArray(l?.text) ? l.text : []),
  }));

/** The range between two positions taken out (its lines joined): the new body. */
export function deleteRange(body, from, to) {
  const [s, e] = ordered(from, to);
  const out = clone(body);
  if (!out[s.line] || !out[e.line]) return out;
  const [head] = splitRuns(out[s.line].text, s.at);
  const [, tail] = splitRuns(out[e.line].text, e.at);
  out.splice(s.line, e.line - s.line + 1, withText(out[s.line], tidyRuns([...head, ...tail])));
  return out;
}

/**
 * Text typed over a selection of several lines (Ctrl+A twice, a drag across lines): the lines
 * joined into one as deleteRange does, with `text` at the selection's start. A first line typed
 * over from its start takes the style of the first selected line that isn't a Label (a Label is
 * a small line over a title: typing over a whole text with one, everything became a Label, G3);
 * else it keeps its own. Returns { body, at } (the caret after the text), or null when the
 * selection is in one line (the browser's own typing does that).
 */
export function typeOver(body, from, to, text) {
  const [s, e] = ordered(from, to);
  if (s.line === e.line || !body?.[s.line] || !body[e.line]) return null;
  const out = deleteRange(body, s, e);
  const line = out[s.line];
  if (s.at === 0) {
    const main = body.slice(s.line, e.line + 1).find((l) => l?.style !== 'label');
    if (main && line.style === 'label') {
      line.style = main.style;
      if (listOf(main)) line.list = main.list;
    }
  }
  const [head, tail] = splitRuns(line.text, s.at);
  line.text = tidyRuns([...head, { t: text }, ...tail]);
  return { body: out, at: { line: s.line, at: s.at + text.length } };
}

/**
 * Pasted lines ([{ style, text }], pastedLines) put in over a selection: one line goes into
 * the caret's line; more each become their own line between its two halves (an empty half
 * goes). Returns { body, at } (at: the caret after them).
 */
export function insertLines(body, from, to, lines) {
  const base = deleteRange(body.length ? body : [{ style: 'paragraph', text: [] }], from, to);
  const [s] = ordered(from, to);
  const pos = { line: Math.min(s.line, base.length - 1), at: s.at };
  const line = base[pos.line];
  const [head, tail] = splitRuns(line.text, pos.at);
  if (!lines.length) return { body: base, at: pos };
  if (lines.length === 1) {
    line.text = tidyRuns([...head, ...lines[0].text, ...tail]);
    return {
      body: base,
      at: { line: pos.line, at: pos.at + lineLength(lines[0]) },
    };
  }
  const mid = lines.map((l) => withText(l, tidyRuns(l.text)));
  const parts = [
    ...(head.length ? [withText(line, tidyRuns(head))] : []),
    ...mid,
    ...(tail.length ? [withText(line, tidyRuns(tail))] : []),
  ];
  base.splice(pos.line, 1, ...parts);
  const last = pos.line + (head.length ? 1 : 0) + mid.length - 1;
  return { body: base, at: { line: last, at: lineLength(base[last]) } };
}

/**
 * Plain pasted text as lines: a blank line starts a new Paragraph line, a single newline is a
 * line break in it.
 */
export function plainLines(text) {
  return String(text ?? '')
    .replace(/\r\n?/g, '\n')
    .split(/\n[ \t]*\n+/)
    .map((p) => p.replace(/[ \t]+\n|\n[ \t]+/g, '\n').trim())
    .filter(Boolean)
    .map((p) => ({ style: 'paragraph', text: [{ t: p }] }));
}

const BLOCK_TAGS = new Set(
  'P DIV H1 H2 H3 H4 H5 H6 LI UL OL BLOCKQUOTE PRE SECTION ARTICLE HEADER FOOTER TABLE TR FIGURE FIGCAPTION DL DT DD HR ADDRESS MAIN ASIDE NAV'.split(
    ' ',
  ),
);
const SKIP_TAGS = new Set(
  'SCRIPT STYLE META TITLE HEAD LINK NOSCRIPT TEMPLATE IFRAME OBJECT SVG IMG'.split(' '),
);

/** The link an editor <a data-ts-link> carries (renderRun: editing), or null. */
export function ownLink(n) {
  let own;
  try {
    own = JSON.parse(n.getAttribute?.('data-ts-link') || 'null');
  } catch {
    return null;
  }
  return own && !linkProblem(own) ? own : null;
}

/**
 * Pasted HTML (a parsed DOM tree: any node with nodeType, tagName, childNodes, getAttribute,
 * style) as lines: every block (a paragraph, a heading, a list item, …) its own Paragraph
 * line, <br> a line break in it; only bold, italic and safe links kept (no styles, fonts,
 * colors or sizes). `safe(href)`: is the link allowed (hrefs.js isSafeHref).
 * A link copied from the editor (data-ts-link) is read as itself.
 */
export function htmlLines(root, safe) {
  const lines = [];
  let cur = null;
  const pre = { on: 0 };
  const lists = []; // the <ul> / <ol>s we are in
  let item = null; // the list of the <li> we are in (a line closed in it is its item)
  const close = () => {
    if (cur) {
      // spaces at a line's edges and around its breaks go
      const runs = tidyRuns(cur);
      if (runs.length && isText(runs[0]))
        runs[0] = { ...runs[0], t: runs[0].t.replace(/^\s+/, '') };
      const z = runs.at(-1);
      if (z && isText(z)) runs[runs.length - 1] = { ...z, t: z.t.replace(/\s+$/, '') };
      const text = tidyRuns(
        runs.map((r) => (isText(r) ? { ...r, t: r.t.replace(/ ?\n ?/g, '\n') } : r)),
      );
      if (text.length) lines.push({ style: 'paragraph', ...(item ? { list: item } : {}), text });
    }
    cur = null;
  };
  const push = (t, marks, link) => {
    if (!t) return;
    cur = cur || [];
    cur.push({
      t,
      ...(marks.length ? { marks: MARKS.filter((m) => marks.includes(m)) } : {}),
      ...(link ? { link } : {}),
    });
  };
  const walk = (n, marks, link) => {
    if (n.nodeType === 3) {
      let t = String(n.textContent ?? n.nodeValue ?? '').replace(/\u00a0/g, ' ');
      if (!pre.on) t = t.replace(/\s+/g, ' ');
      if (!cur && !t.trim()) return; // whitespace between blocks
      if (!pre.on) return void push(t, marks, link);
      // kept newlines (<pre>, white-space: pre*, as a code editor or a text field copies):
      // as plain text, a blank line a new line, a newline a break in it (F38)
      t.replace(/\r\n?/g, '\n')
        .split(/\n[ \t]*\n+/)
        .forEach((part, i) => {
          if (i) close();
          push(i ? part.replace(/^\n+/, '') : part, marks, link);
        });
      return;
    }
    if (n.nodeType !== 1 && n.nodeType !== 9 && n.nodeType !== 11) return;
    const tag = String(n.tagName || '').toUpperCase();
    if (SKIP_TAGS.has(tag)) return;
    if (tag === 'BR') {
      push('\n', marks, link);
      return;
    }
    const block = BLOCK_TAGS.has(tag);
    if (block) close();
    const style = n.style || {};
    const weight = String(style.fontWeight || '');
    const next = [...marks];
    const bold =
      tag === 'B' ||
      tag === 'STRONG' ||
      weight === 'bold' ||
      weight === 'bolder' ||
      Number(weight) >= 600;
    // a Google Docs paste wraps everything in <b style="font-weight:normal">
    const notBold = weight === 'normal' || (weight && Number(weight) < 600);
    if (bold && !notBold && !next.includes('b')) next.push('b');
    if ((tag === 'I' || tag === 'EM' || style.fontStyle === 'italic') && !next.includes('i'))
      next.push('i');
    let nl = link;
    if (tag === 'A') {
      // a link copied from the editor carries itself (data-ts-link): its href is the editor's
      // "#" made absolute by the copy (http://…/?draft=…#), never the link
      const href = (n.getAttribute?.('href') || '').trim();
      nl = ownLink(n) || (href && safe(href) ? { href } : null);
    }
    // newlines kept: a <pre>, or an element whose white-space keeps them (pre, pre-wrap, …)
    const keeps =
      tag === 'PRE' || /^(pre|pre-wrap|pre-line|break-spaces)$/.test(style.whiteSpace || '');
    if (keeps) pre.on++;
    if (tag === 'UL' || tag === 'OL') lists.push(tag === 'OL' ? 'number' : 'bullet');
    const was = item;
    if (tag === 'LI') item = lists.at(-1) || 'bullet';
    for (const c of n.childNodes || []) walk(c, next, nl);
    if (block) close();
    if (tag === 'LI') item = was;
    if (tag === 'UL' || tag === 'OL') lists.pop();
    if (keeps) pre.on--;
  };
  walk(root, [], null);
  close();
  return lines;
}
