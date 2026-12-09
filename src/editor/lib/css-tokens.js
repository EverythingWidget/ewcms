export function tokensOf(...sources) {
  const raw = {};
  for (const src of sources)
    for (const m of src.matchAll(/^\s*(--[\w-]+):\s*([^;]+);/gm)) raw[m[1]] = m[2].trim();
  const value = (name, seen = new Set()) => {
    const v = raw[name];
    const ref = v && /^var\((--[\w-]+)\)$/.exec(v);
    if (!ref) return v;
    if (seen.has(name)) return undefined;
    seen.add(name);
    return value(ref[1], seen);
  };
  return value;
}

export function rgbOf(hex) {
  const h = String(hex).replace('#', '');
  const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)).join(' ');
}

export function uiTokens(...sources) {
  const v = tokensOf(...sources);
  return {
    accent: v('--c-accent'),
    accentRgb: rgbOf(v('--c-accent')),
    chipRgb: rgbOf(v('--teal-400')),
    warningRgb: rgbOf(v('--c-warning')),
    onAccent: v('--c-on-accent'),
    error: v('--c-error'),
    placeholder: v('--c-text-dim'),
    peekLine: v('--c-line-peek'),
    white: v('--white'),
    black: v('--black'),
    font: v('--f-mono'),
    fsXs: v('--fs-xs'),
    radiusXs: v('--radius-xs'),
    radiusSm: v('--radius-sm'),
    zOverlay: v('--z-overlay'),
    zOverlayBox: v('--z-overlay-box'),
    durFast: v('--dur-fast'),
    durBase: v('--dur-base'),
    durSlow: v('--dur-slow'),
  };
}
