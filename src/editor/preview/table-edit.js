export function attachTableEdit({ doc, clicks, startRich }) {
  const onClick = (e) => {
    if (clicks() !== 'arrange' || e.altKey) return false;
    const t = e.target instanceof doc.defaultView.Element ? e.target : null;
    const cell = t?.closest('[data-table-cell]');
    if (cell && !cell.isContentEditable) {
      e.preventDefault();
      e.stopPropagation();
      startRich(cell, e.clientX, e.clientY);
      return true;
    }
    return false;
  };

  return { onClick };
}
