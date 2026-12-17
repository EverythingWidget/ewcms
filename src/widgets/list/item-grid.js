import { COLS } from '../../render/layout/grid.js';

export const itemSection = (tpl) =>
  Array.isArray(tpl?.sections) && tpl.sections[0] && typeof tpl.sections[0] === 'object'
    ? tpl.sections[0]
    : null;

export const itemWidgets = (tpl) => {
  const w = itemSection(tpl)?.widgets;
  return Array.isArray(w) ? w : [];
};

export const ITEM_WIDGETS = '/sections/0/widgets';

export const GRID_STYLE_KEYS = [
  'padding',
  'spacing',
  'imageRatio',
  'imageFit',
  'imagePlacement',
  'textOverImage',
  'align',
];

export const STACK_ROWS_GAP = 2;

export function stackToGrid(widgets, style, newId) {
  const ratio =
    typeof style?.imageRatio === 'string' && style.imageRatio !== 'auto'
      ? style.imageRatio.replace('/', ':')
      : '';
  let prev = null;
  return (widgets || []).map((w) => {
    const id = newId();
    const base = {
      col: 1,
      span: COLS,
      ...(prev ? { link: { to: prev, gap: STACK_ROWS_GAP } } : { row: 1 }),
    };
    prev = id;
    const sized = w.type === 'image' && ratio ? { size: 'aspect', aspect: ratio } : {};
    if (sized.size) {
      const [rw, rh] = ratio.split(':').map(Number);
      base.rows = Math.max(1, Math.round((COLS * rh) / rw));
    }
    return { id, ...w, ...sized, layout: { base } };
  });
}

export const gridStyle = (style) =>
  Object.fromEntries(
    Object.entries(style && typeof style === 'object' ? style : {}).filter(
      ([k]) => !GRID_STYLE_KEYS.includes(k),
    ),
  );
