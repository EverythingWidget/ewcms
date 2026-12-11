export const MIN_H = 160;

export function popoverSide({ full, roomBelow, roomAbove, minH = MIN_H }) {
  const above = full <= roomBelow ? false : full <= roomAbove ? true : roomAbove > roomBelow;
  const room = above ? roomAbove : roomBelow;
  return { above, h: Math.min(full, Math.max(room, minH)) };
}

export function popoverWidth({ width, min = 190, triggerW, contentW, maxW }) {
  if (width === 'fit') return Math.min(Math.max(triggerW, contentW), maxW);
  if (width === 'anchor') return Math.max(triggerW, min);
  return width;
}

export function popoverMaxWidth(box, edge = 8) {
  return Math.floor((box.width ?? box.right - box.left) - edge * 2);
}

export function popoverLeft({ align = 'center', triggerLeft, triggerW, w, box, edge = 8 }) {
  let left =
    align === 'end'
      ? triggerLeft + triggerW - w
      : align === 'start'
        ? triggerLeft
        : triggerLeft + triggerW / 2 - w / 2;
  left = Math.min(left, box.right - edge - w);
  left = Math.max(left, box.left + edge);
  return left;
}

export function popoverTarget({ trigger, icon, whole = false }) {
  return whole || !icon ? trigger : icon;
}
