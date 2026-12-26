const overlaps = (a, b) =>
  a.row < b.row + b.rows && b.row < a.row + a.rows && a.col < b.col + b.span && b.col < a.col + a.span;

export function stackedRows(items) {
  const placed = [];
  const at = {};
  for (const widget of items) {
    const rows = Number.isInteger(widget.need) && widget.need > 0 ? widget.need : widget.rows;
    const col = widget.col;
    const span = widget.span;
    let row = 1;
    while (placed.some((p) => overlaps({ row, rows, col, span }, p))) row++;
    const next = { id: widget.id, row, rows, col, span };
    placed.push(next);
    at[widget.id] = { row, rows };
  }
  return at;
}

export function resolveRows(items, sectionRows = 1) {
  const byId = new Map();
  for (const widget of items)
    byId.set(widget.id, {
      ...widget,
      now: Number.isInteger(widget.need) && widget.need > 0 ? widget.need : widget.rows,
    });
  const placed = (heightOf) => {
    const at = {};
    const busy = new Set();
    const place = (widget) => {
      if (at[widget.id]) return at[widget.id];
      let row = widget.row;
      const lead = widget.link && widget.link.to !== widget.id ? byId.get(widget.link.to) : null;
      if (lead && !busy.has(lead.id)) {
        busy.add(widget.id);
        const l = place(lead);
        busy.delete(widget.id);
        // A cycle places this widget while its leader resolves, so its row is already set.
        if (!at[widget.id])
          row = l.row + l.rows + (Number.isInteger(widget.link.gap) ? widget.link.gap : 0);
      }
      if (at[widget.id]) return at[widget.id];
      at[widget.id] = { row: Math.max(1, row), rows: heightOf(widget) };
      return at[widget.id];
    };
    for (const widget of byId.values()) place(widget);
    return at;
  };
  const at = placed((widget) => widget.now);
  // A follower sits under its leader, so its stored row is not an input here.
  const storedAt = placed((widget) => widget.rows);
  let end = 0;
  let stored = 0;
  for (const widget of byId.values()) {
    end = Math.max(end, at[widget.id].row + widget.now - 1);
    stored = Math.max(stored, storedAt[widget.id].row + widget.rows - 1);
  }
  const rows = byId.size ? end + Math.max(0, sectionRows - stored) : sectionRows;
  return { rows: Math.max(1, rows), at };
}

const ROW_MEASURE_SLACK = 0.01;
export const rowsFor = (px, row) => Math.max(1, Math.ceil(px / row - ROW_MEASURE_SLACK));

export const aspectRows = (width, [w, h], step) => rowsFor((width * h) / w, step);
