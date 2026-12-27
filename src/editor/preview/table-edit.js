import {
  addCol,
  addRow,
  moveCol,
  moveRow,
} from '../../widgets/table/ops.js';

const rowsPtr = (cellPtr) => String(cellPtr || '').replace(/\/rows\/\d+\/\d+$/, '/rows');

function writeRows(store, file, ptr, rows) {
  store.set(file, ptr, rows, { source: 'preview', structure: true });
}

export function attachTableEdit({ doc, store, clicks, startRich }) {
  let drag = null;

  const widgetOf = (el) => el?.closest?.('[data-widget], [data-tw]');
  const rowsOf = (widgetEl) => {
    const cell = widgetEl?.querySelector('[data-table-cell]');
    if (!cell?.dataset.edit) return null;
    const i = cell.dataset.edit.indexOf('#');
    return { file: cell.dataset.edit.slice(0, i), ptr: rowsPtr(cell.dataset.edit.slice(i + 1)) };
  };

  const onPointerDown = (e) => {
    if (clicks() !== 'arrange' || e.button !== 0) return;
    const t = e.target instanceof doc.defaultView.Element ? e.target : null;
    const grip = t?.closest('[data-table-row], [data-table-col]');
    if (!grip) return;
    e.preventDefault();
    e.stopPropagation();
    const widgetEl = widgetOf(grip);
    const ref = rowsOf(widgetEl);
    if (!ref) return;
    drag = {
      kind: grip.hasAttribute('data-table-row') ? 'row' : 'col',
      from: Number(grip.dataset.tableRow ?? grip.dataset.tableCol),
      ref,
      widgetEl,
    };
  };

  const onPointerUp = (e) => {
    if (!drag) return;
    const t = doc.elementFromPoint?.(e.clientX, e.clientY);
    const hit =
      drag.kind === 'row' ? t?.closest?.('[data-table-row], [data-row]') : t?.closest?.('[data-table-col], [data-col]');
    const to = Number(
      drag.kind === 'row' ? (hit?.dataset.tableRow ?? hit?.dataset.row) : (hit?.dataset.tableCol ?? hit?.dataset.col),
    );
    const rows = store.get(drag.ref.file, drag.ref.ptr);
    if (Number.isInteger(to) && Array.isArray(rows))
      writeRows(
        store,
        drag.ref.file,
        drag.ref.ptr,
        drag.kind === 'row' ? moveRow(rows, drag.from, to) : moveCol(rows, drag.from, to),
      );
    drag = null;
  };

  const onClick = (e) => {
    if (clicks() !== 'arrange' || e.altKey) return false;
    const t = e.target instanceof doc.defaultView.Element ? e.target : null;
    const add = t?.closest('[data-table-add]');
    if (add) {
      e.preventDefault();
      e.stopPropagation();
      const ref = rowsOf(widgetOf(add));
      const rows = ref && store.get(ref.file, ref.ptr);
      if (ref && Array.isArray(rows))
        writeRows(store, ref.file, ref.ptr, add.dataset.tableAdd === 'col' ? addCol(rows) : addRow(rows));
      return true;
    }
    const cell = t?.closest('[data-table-cell]');
    if (cell && !cell.isContentEditable) {
      e.preventDefault();
      e.stopPropagation();
      startRich(cell, e.clientX, e.clientY);
      return true;
    }
    return false;
  };

  doc.addEventListener('pointerdown', onPointerDown, true);
  doc.addEventListener('pointerup', onPointerUp, true);
  return { onClick };
}
