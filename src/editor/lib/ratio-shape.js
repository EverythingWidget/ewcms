/**
 * A ratio's outline for the Aspect popup's buttons: the "w:h" rectangle fitted in a 24 x 24 box
 * (its longer side 22), centred, all to the half pixel. null for a text that is no ratio.
 */
import { ratioOf } from '../../render/layout/index.js';

export const SHAPE_BOX = 24;
const LONG = 22;
const half = (n) => Math.round(n * 2) / 2;

export function ratioShape(text) {
  const r = ratioOf(text);
  if (!r) return null;
  const k = LONG / Math.max(r[0], r[1]);
  const w = half(r[0] * k);
  const h = half(r[1] * k);
  return { x: half((SHAPE_BOX - w) / 2), y: half((SHAPE_BOX - h) / 2), w, h };
}
