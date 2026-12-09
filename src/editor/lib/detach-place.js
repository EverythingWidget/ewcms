export const DETACH_CLEAR = 16;
const DETACH_END = 16;

export function detachPlace(bar, chip = 60) {
  const mid = bar / 2;
  const along = mid - DETACH_CLEAR - DETACH_END >= chip;
  return { x: mid + DETACH_CLEAR, y: along ? 0 : DETACH_CLEAR, from: 'left' };
}
