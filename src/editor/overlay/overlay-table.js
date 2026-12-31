import { rectOf } from '../../render/layout/geometry.js';
import { moveCol, moveRow } from '../../widgets/table/ops.js';

const GRIP = 24;
const ROW_SVG =
  '<svg viewBox="0 0 8 12" aria-hidden="true"><circle cx="2" cy="2" r="1"/><circle cx="6" cy="2" r="1"/><circle cx="2" cy="6" r="1"/><circle cx="6" cy="6" r="1"/><circle cx="2" cy="10" r="1"/><circle cx="6" cy="10" r="1"/></svg>';
const COL_SVG =
  '<svg viewBox="0 0 12 8" aria-hidden="true"><circle cx="2" cy="2" r="1"/><circle cx="6" cy="2" r="1"/><circle cx="10" cy="2" r="1"/><circle cx="2" cy="6" r="1"/><circle cx="6" cy="6" r="1"/><circle cx="10" cy="6" r="1"/></svg>';

export function createOverlayTable(ctx) {
  const { S, ui, arranging, widgetEl, widgetOf, kick, noSelect, escKeys, ontable } = ctx;

  const cellsOf = (el) => [...(el?.querySelectorAll('[data-table-cell]') || [])];
  const tableOf = (el) => (cellsOf(el).length ? el : null);

  function paint(node, kind, i) {
    node.type = 'button';
    node.className = 'table-grip';
    if (kind === 'row') {
      node.dataset.tableRow = String(i);
      delete node.dataset.tableCol;
      node.innerHTML = ROW_SVG;
      node.setAttribute('aria-label', `Move row ${i + 1}`);
    } else {
      node.dataset.tableCol = String(i);
      delete node.dataset.tableRow;
      node.innerHTML = COL_SVG;
      node.setAttribute('aria-label', `Move column ${i + 1}`);
    }
  }

  function drawTable() {
    const host = S.els.table;
    if (!host) return;
    const el =
      arranging() && ui.widget && !S.drag && !S.group && !S.boxing && !S.linking
        ? tableOf(widgetEl(ui.widget))
        : null;
    const editing = !!el?.querySelector('[contenteditable]');
    host.hidden = !el || editing;
    host.classList.toggle('is-dragging', !!S.tableDrag);
    if (!el || editing) {
      host.replaceChildren();
      return;
    }
    const cells = cellsOf(el);
    const rows = [...new Set(cells.map((c) => Number(c.dataset.row)))].sort((a, b) => a - b);
    const cols = [...new Set(cells.map((c) => Number(c.dataset.col)))].sort((a, b) => a - b);
    const table = rectOf(el.querySelector('table') || el, S.win);
    const want = cols.length + rows.length;
    while (host.children.length > want) host.lastElementChild.remove();
    while (host.children.length < want) host.append(S.doc.createElement('button'));
    cols.forEach((c, i) => {
      const g = host.children[i];
      paint(g, 'col', c);
      const r = rectOf(
        cells.find((n) => Number(n.dataset.col) === c),
        S.win,
      );
      g.style.left = `${r.x + r.w / 2 - GRIP / 2}px`;
      g.style.top = `${Math.max(0, table.y - GRIP)}px`;
    });
    rows.forEach((row, i) => {
      const g = host.children[cols.length + i];
      paint(g, 'row', row);
      const r = rectOf(
        cells.find((n) => Number(n.dataset.row) === row),
        S.win,
      );
      g.style.left = `${Math.max(0, table.x - GRIP)}px`;
      g.style.top = `${r.y + r.h / 2 - GRIP / 2}px`;
    });
  }

  function indexAt(kind, x, y, el) {
    const cells = cellsOf(el);
    let best = null;
    let dist = Infinity;
    for (const cell of cells) {
      const box = cell.getBoundingClientRect();
      const hit = kind === 'row' ? y >= box.top && y <= box.bottom : x >= box.left && x <= box.right;
      const mid = kind === 'row' ? (box.top + box.bottom) / 2 : (box.left + box.right) / 2;
      const d = Math.abs((kind === 'row' ? y : x) - mid);
      if (hit) return Number(kind === 'row' ? cell.dataset.row : cell.dataset.col);
      if (d < dist) {
        dist = d;
        best = Number(kind === 'row' ? cell.dataset.row : cell.dataset.col);
      }
    }
    return best;
  }

  function startTable(e) {
    const gripEl = e.target.closest?.('.table-grip');
    if (!gripEl || !ui.widget) return;
    const el = tableOf(widgetEl(ui.widget));
    if (!el) return;
    e.preventDefault();
    e.stopPropagation();
    noSelect(true);
    S.tableDrag = {
      kind: gripEl.dataset.tableRow != null ? 'row' : 'col',
      from: Number(gripEl.dataset.tableRow ?? gripEl.dataset.tableCol),
      id: ui.widget,
      el,
    };
    S.win.addEventListener('pointermove', moveTable, true);
    S.win.addEventListener('pointerup', endTable, true);
    escKeys(cancelTable, true);
    kick();
  }

  function moveTable() {
    kick();
  }

  function stopTable() {
    S.win.removeEventListener('pointermove', moveTable, true);
    S.win.removeEventListener('pointerup', endTable, true);
    escKeys(cancelTable, false);
    noSelect(false);
    S.tableDrag = null;
    kick();
  }

  function endTable(e) {
    const drag = S.tableDrag;
    if (!drag) return;
    const to = indexAt(drag.kind, e.clientX, e.clientY, drag.el);
    const rows = widgetOf(drag.id)?.rows;
    stopTable();
    if (!Number.isInteger(to) || !Array.isArray(rows) || to === drag.from) return;
    ontable(
      drag.id,
      drag.kind === 'row' ? moveRow(rows, drag.from, to) : moveCol(rows, drag.from, to),
    );
  }

  function cancelTable(e) {
    if (e.key !== 'Escape' || !S.tableDrag) return;
    e.preventDefault();
    e.stopPropagation();
    stopTable();
  }

  return { drawTable, startTable };
}
