export const POP_W = 380;
export const GAP = 12;
export const EDGE = 12;
const KEY = 'ewcms:widget-popup';

export function clampPos({ left, top }, { vw, vh, w = POP_W, h = 0 }) {
  const maxL = Math.max(EDGE, vw - EDGE - w);
  const maxT = Math.max(EDGE, vh - EDGE - Math.min(h, vh - 2 * EDGE));
  return {
    left: Math.round(Math.min(Math.max(left, EDGE), maxL)),
    top: Math.round(Math.min(Math.max(top, EDGE), maxT)),
  };
}

export function anchorPos({ panel, card, vw, vh, h = 0 }) {
  const left = (panel?.left ?? vw) - GAP - POP_W;
  const top = card?.top ?? (panel?.top ?? 0) + 120;
  return clampPos({ left, top }, { vw, vh, h });
}

export function createPopup(store = globalThis.sessionStorage) {
  let id = null;
  let moved = null;
  try {
    moved = JSON.parse(store?.getItem(KEY) || 'null');
  } catch {
    moved = null;
  }
  return {
    get id() {
      return id;
    },
    get moved() {
      return moved;
    },
    open(next) {
      const swapped = id !== null && id !== next;
      id = next;
      return { swapped };
    },
    close() {
      const was = id;
      id = null;
      return was;
    },
    drag(pos) {
      moved = { left: Math.round(pos.left), top: Math.round(pos.top) };
      try {
        store?.setItem(KEY, JSON.stringify(moved));
      } catch {
        // private mode: kept in memory only
      }
    },
    place(at) {
      return moved ? clampPos(moved, at) : anchorPos(at);
    },
  };
}
