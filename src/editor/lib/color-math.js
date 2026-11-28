/**
 * The colour picker's maths (ColorPicker.svelte): #rrggbb ↔ RGB, HSL and HSB (HSV), whole
 * numbers for what the fields show. No Svelte, no DOM. A colour is stored as #rrggbb only
 * (files never hold hsl()); the other forms are how the picker shows and edits it.
 *   rgb  [r, g, b] 0–255   hsl  [h 0–360, s 0–100, l 0–100]   hsb  [h 0–360, s 0–100, b 0–100]
 */
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

/** What a hex field takes: "#abc", "abc", "#aabbcc" (any case) → "#aabbcc", else null. */
export function parseHex(v) {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(v ?? '').trim());
  if (!m) return null;
  const h = m[1].toLowerCase();
  return `#${h.length === 3 ? [...h].map((c) => c + c).join('') : h}`;
}

export const hexToRgb = (hex) => {
  const h = parseHex(hex) ?? '#000000';
  return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
};

export const rgbToHex = (rgb) =>
  `#${rgb.map((c) => clamp(Math.round(c), 0, 255).toString(16).padStart(2, '0')).join('')}`;

/** RGB → HSB, unrounded (the picker keeps these so a grey keeps its hue while dragging). */
export function rgbToHsb([r, g, b]) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d + 6) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
  }
  return [h * 60, max ? (d / max) * 100 : 0, max * 100];
}

export function hsbToRgb([h, s, v]) {
  s = clamp(s, 0, 100) / 100;
  v = clamp(v, 0, 100) / 100;
  const f = (n) => {
    const k = (n + clamp(h, 0, 360) / 60) % 6;
    return (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255;
  };
  return [f(5), f(3), f(1)];
}

/** HSB ↔ HSL (the same colour). */
export function hsbToHsl([h, s, v]) {
  const sat = s / 100;
  const val = v / 100;
  const l = val * (1 - sat / 2);
  return [h, l === 0 || l === 1 ? 0 : ((val - l) / Math.min(l, 1 - l)) * 100, l * 100];
}

export function hslToHsb([h, s, l]) {
  const sat = s / 100;
  const light = l / 100;
  const v = light + sat * Math.min(light, 1 - light);
  return [h, v === 0 ? 0 : 2 * (1 - light / v) * 100, v * 100];
}

/** The numbers each tab has for a colour (unrounded: what an edit keeps of the others). */
export function exactChannels(format, hsb) {
  if (format === 'rgb') return hsbToRgb(hsb);
  return format === 'hsl' ? hsbToHsl(hsb) : hsb;
}

/** The numbers each tab shows for a colour (whole numbers). */
export const channelsOf = (format, hsb) => exactChannels(format, hsb).map(Math.round);

/** The most each channel of a tab takes. */
export const CHANNEL_MAX = { rgb: [255, 255, 255], hsl: [360, 100, 100], hsb: [360, 100, 100] };

/** The HSB a tab's edited channels make (the old HSB kept when the colour is the same). */
export function hsbFromChannels(format, values) {
  const max = CHANNEL_MAX[format];
  const v = values.map((n, i) => clamp(Math.round(n), 0, max[i]));
  if (format === 'rgb') return rgbToHsb(v);
  return format === 'hsl' ? hslToHsb(v) : v;
}
