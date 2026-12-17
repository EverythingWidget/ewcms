import { WIDGET_TYPES } from '../../widgets/index.js';

export const PLACES = [
  ['left top', 'Top left'],
  ['center top', 'Top'],
  ['right top', 'Top right'],
  ['left center', 'Left'],
  ['center', 'Center'],
  ['right center', 'Right'],
  ['left bottom', 'Bottom left'],
  ['center bottom', 'Bottom'],
  ['right bottom', 'Bottom right'],
];
export const V_PLACES = [
  ['top', 'Top'],
  ['center', 'Middle'],
  ['bottom', 'Bottom'],
];
export const H_PLACES = [
  ['left', 'Left'],
  ['center', 'Center'],
  ['right', 'Right'],
];
export const BOXES = ['fit', 'fill'];

export function placementOf(type) {
  const p = (typeof type === 'string' ? WIDGET_TYPES[type] : type)?.placement;
  if (!p) return null;
  const axes = ['v', 'h'].includes(p.axes) ? p.axes : 'both';
  return {
    axes,
    box: p.box !== false,
    fill: p.fill === true,
    place: p.place || (axes === 'v' ? 'top' : axes === 'h' ? 'left' : 'left top'),
    media: p.media === true,
  };
}

export const placesOf = (p) => (p?.axes === 'v' ? V_PLACES : p?.axes === 'h' ? H_PLACES : PLACES);

export function fillOf(widget) {
  const p = placementOf(widget?.type);
  if (!p || !p.box) return false;
  return BOXES.includes(widget?.box) ? widget.box === 'fill' : p.fill;
}

export function placeOfBox(widget) {
  const p = placementOf(widget?.type);
  if (!p) return null;
  return placesOf(p).some(([v]) => v === widget?.place) ? widget.place : p.place;
}

const H = { left: 'start', right: 'end' };
const V = { top: 'start', bottom: 'end' };
export function alignOf(place) {
  const w = String(place || '').split(/\s+/);
  return {
    h: H[w.find((x) => x in H)] || 'center',
    v: V[w.find((x) => x in V)] || 'center',
  };
}

const isSet = (widget) => widget?.box !== undefined || widget?.place !== undefined;

export function placeClass(widget) {
  const p = placementOf(widget?.type);
  if (!p || p.media || !isSet(widget)) return '';
  return (
    ' wgt--placed' + (p.axes === 'v' ? ' wgt--place-v' : '') + (fillOf(widget) ? ' wgt--fill' : '')
  );
}

export function placeVars(widget) {
  const p = placementOf(widget?.type);
  if (!p || !isSet(widget)) return '';
  const place = placeOfBox(widget);
  if (p.media) return `;--fit:${fillOf(widget) ? 'cover' : 'contain'};--pos:${place}`;
  const a = alignOf(place);
  return (p.axes === 'v' ? '' : `;--ph:${a.h}`) + (p.axes === 'h' ? '' : `;--pv:${a.v}`);
}

export function checkPlacement(widget) {
  const out = [];
  const p = placementOf(widget?.type);
  if (widget?.box !== undefined && (!p?.box || !BOXES.includes(widget.box)))
    out.push(p?.box ? '"box" must be fit or fill' : '"box": this widget has no Fit / Fill');
  if (widget?.place !== undefined && !(p && placesOf(p).some(([v]) => v === widget.place)))
    out.push(
      p
        ? `"place" must be one of ${placesOf(p)
            .map(([v]) => v)
            .join(', ')}`
        : '"place": this widget has no placement',
    );
  return out;
}
