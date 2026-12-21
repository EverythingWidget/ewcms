import { isObject } from '../../render/is.js';

const PX = (...n) => n;
export const STYLE_KEYS = {
  imageRatio: ['1/1', '4/5', '4/3', '3/2', '16/9', 'auto'],
  imageFit: ['fill', 'fit'],
  imagePlacement: ['above', 'beside'],
  radius: PX(0, 4, 8, 12, 16, 24),
  border: ['none', 'line', 'strong', 'bottom', 'top', 'between'],
  borderWidth: PX(1, 2, 3, 4),
  padding: PX(0, 8, 12, 16, 24, 32),
  spacing: PX(0, 4, 8, 12, 16, 24),
  textOverImage: ['none', 'bottom'],
  hoverEffect: ['none', 'accent', 'zoom', 'shift', 'lift'],
  textBody: ['lines', 'prose'],
  align: ['start', 'center', 'end'],
};

export const PRESET_STYLES = {
  'preset:card': {
    imageRatio: '4/5',
    imagePlacement: 'above',
    hoverEffect: 'accent',
    textBody: 'lines',
  },
  'preset:plain': {
    imageRatio: '4/3',
    imagePlacement: 'above',
    padding: 0,
    border: 'none',
    hoverEffect: 'accent',
    textBody: 'prose',
  },
  'preset:panel': {
    imageRatio: '4/5',
    imagePlacement: 'above',
    padding: 0,
    textOverImage: 'bottom',
    hoverEffect: 'zoom',
    textBody: 'lines',
  },
  'preset:row': {
    imageRatio: '4/3',
    imagePlacement: 'beside',
    border: 'bottom',
    hoverEffect: 'shift',
    textBody: 'lines',
  },
  'preset:image': {
    imageRatio: '4/5',
    imageFit: 'fill',
    imagePlacement: 'above',
    padding: 0,
    spacing: 0,
    border: 'none',
    textOverImage: 'none',
    hoverEffect: 'none',
    textBody: 'lines',
  },
};
export const presetStyle = (id) => ({ ...(PRESET_STYLES[id] || PRESET_STYLES['preset:card']) });

export const REMOVED_STYLE_KEYS = {
  titleSize: "the title Text widget's text style sizes the title",
  shadow: "items have no shadow setting yet; the theme's --item-shadow applies to every item",
};

export function styleProblems(style) {
  if (style === undefined) return [];
  if (!isObject(style)) return ['"style" must be an object of item style keys'];
  const out = [];
  for (const [k, v] of Object.entries(style)) {
    const allowed = STYLE_KEYS[k];
    if (Object.hasOwn(REMOVED_STYLE_KEYS, k)) continue;
    if (!allowed)
      out.push(`style.${k} is not an item style key (${Object.keys(STYLE_KEYS).join(', ')})`);
    else if (!allowed.includes(v))
      out.push(
        `style.${k} must be one of ${allowed.map((a) => JSON.stringify(a)).join(', ')} (left out: the theme's)`,
      );
  }
  return out;
}

export const cleanStyle = (style) =>
  isObject(style)
    ? Object.fromEntries(Object.entries(style).filter(([k, v]) => STYLE_KEYS[k]?.includes(v)))
    : {};

const RING = {
  none: 'inset 0 0 0 0 transparent',
  line: 'inset 0 0 0 var(--item-border-w, 1px) var(--color-line)',
  strong: 'inset 0 0 0 var(--item-border-w, 1px) var(--smart-faded)',
  bottom: 'inset 0 calc(var(--item-border-w, 1px) * -1) 0 var(--color-line)',
  top: 'inset 0 var(--item-border-w, 1px) 0 var(--color-line)',
  between: 'inset 0 0 0 0 transparent',
};

export function styleMarkup(style) {
  const s = cleanStyle(style);
  const v = [];
  const put = (name, value) => value !== undefined && v.push(`${name}:${value}`);
  put('--item-image-ratio', s.imageRatio && s.imageRatio.replace('/', ' / '));
  put('--item-image-fit', s.imageFit && (s.imageFit === 'fit' ? 'contain' : 'cover'));
  put('--item-radius', s.radius !== undefined ? `${s.radius}px` : undefined);
  put('--item-border', s.border && RING[s.border]);
  put('--item-border-w', s.borderWidth !== undefined ? `${s.borderWidth}px` : undefined);
  put('--item-pad', s.padding !== undefined ? `${s.padding}px` : undefined);
  put('--item-gap', s.spacing !== undefined ? `${s.spacing}px` : undefined);
  const cls = [
    s.border === 'bottom' && 'li--border-bottom',
    s.border === 'top' && 'li--border-top',
    s.border === 'between' && 'li--border-between',
    s.textOverImage === 'bottom' && 'li--over-bottom',
    s.hoverEffect && `li--hover-${s.hoverEffect}`,
    s.align && s.align !== 'start' && `li--align-${s.align}`,
    s.imagePlacement === 'beside' && 'li--beside',
    s.textBody === 'prose' && 'li--prose',
  ].filter(Boolean);
  return { cls, vars: v.join(';') };
}
