import { html, esc, editable } from '../../render/helpers.js';
import { checkRuns, renderRuns, tidyRuns } from '../../render/text.js';
import { hrefOf } from '../../render/hrefs.js';
import { LOOKS, cellText, lookOf, starterRows } from './ops.js';

const LOOK_OPTIONS = [
  ['lines', 'Lines'],
  ['grid', 'Grid'],
  ['stripes', 'Stripes'],
];

function checkTable(widget) {
  const out = [];
  if (widget.look !== undefined && !LOOKS.includes(widget.look))
    out.push(`"look" must be one of ${LOOKS.join(', ')}`);
  if (widget.header !== undefined && widget.header !== true && widget.header !== false)
    out.push('"header" must be true or false');
  if (widget.rows === undefined) return out;
  if (!Array.isArray(widget.rows)) return [...out, '"rows" must be a list of rows of cells'];
  widget.rows.forEach((row, i) => {
    if (!Array.isArray(row)) {
      out.push(`"rows.${i}" must be a list of cells`);
      return;
    }
    row.forEach((cell, j) => {
      if (!Array.isArray(cell)) {
        out.push(`"rows.${i}.${j}" must be a list of runs`);
        return;
      }
      out.push(...checkRuns(cell, `rows.${i}.${j}`, { properties: false }));
    });
  });
  return out;
}

function cellHtml(cell, ctx, widget, r, c, tag, label) {
  const runs = tidyRuns(Array.isArray(cell) ? cell : []);
  const inner =
    renderRuns(runs, {
      href: (link) => hrefOf(ctx, link, 'a table cell') || '#',
      editing: editable,
    }) || (editable ? '<br>' : '');
  const edit = widget.ed(['rows', r, c], 'rich', { inline: true });
  const lab = label ? ` data-label="${esc(label)}"` : '';
  const mark = editable ? ` data-table-cell data-row="${r}" data-col="${c}"` : '';
  return html`<${tag}${edit}${lab}${mark}>${inner}</${tag}>`;
}

function chrome(rows) {
  if (!editable) return '';
  const cols = rows.reduce((n, row) => Math.max(n, row.length), 0);
  const colGrips = Array.from(
    { length: cols },
    (_, c) =>
      html`<button type="button" class="table__grip table__grip--col" data-table-col="${c}" aria-label="Move column ${c + 1}"><span></span></button>`,
  );
  const rowGrips = rows.map(
    (_, r) =>
      html`<button type="button" class="table__grip table__grip--row" data-table-row="${r}" aria-label="Move row ${r + 1}"><span></span></button>`,
  );
  return html`<div class="table__chrome">
    <div class="table__cols">${colGrips}<button type="button" class="table__add table__add--col" data-table-add="col" aria-label="Add column">+</button></div>
    <div class="table__rows">${rowGrips}</div>
    <button type="button" class="table__add table__add--row" data-table-add="row">+ Add row</button>
  </div>`;
}

export const table = {
  type: 'table',
  tableSettings: true,
  added: { size: 'auto', span: 80 },
  label: 'Table',
  icon: 'table',
  line: 'Rows and columns of text',
  sketch: 'table',
  drawing: ['width-90 height-4', 'width-90 height-4', 'width-90 height-4'],
  hint: 'Click a cell to edit it. Bold, italic, links, rows and columns are in its toolbar.',
  settings: [
    { key: 'look', label: 'Look', type: 'seg', options: LOOK_OPTIONS, default: 'lines' },
    { key: 'header', label: 'Header row', type: 'boolean' },
    { key: 'rows', label: 'Rows', type: 'rich', hidden: true },
  ],
  renderOnChange: ['look', 'header', 'rows'],
  defaults: { look: 'lines', header: true, rows: starterRows(), config: {} },
  check: checkTable,
  render: (s, ctx, widget) => {
    const look = lookOf(s.look);
    const header = s.header === true;
    const rows = Array.isArray(s.rows) ? s.rows : [];
    const labels = header && rows[0] ? rows[0].map(cellText) : [];
    const rowHtml = (row, r) => {
      const tag = header && r === 0 ? 'th' : 'td';
      const cells = (Array.isArray(row) ? row : []).map((cell, c) =>
        cellHtml(cell, ctx, widget, r, c, tag, r > 0 || !header ? labels[c] || '' : ''),
      );
      return html`<tr>${cells}</tr>`;
    };
    const head = header && rows.length ? html`<thead>${rowHtml(rows[0], 0)}</thead>` : '';
    const bodyRows = header ? rows.slice(1) : rows;
    const body = html`<tbody>${bodyRows.map((row, i) => rowHtml(row, header ? i + 1 : i))}</tbody>`;
    return html`<div class="table table--${look}${header ? ' table--header' : ''}">
      ${chrome(rows)}
      <div class="table__scroll"><table>${head}${body}</table></div>
    </div>`;
  },
};

export default table;
