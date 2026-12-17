const CURTAIN_DEFAULTS = {
  in: { duration: 0.7, ease: 'expo.inOut' },
  labelIn: { duration: 0.45, ease: 'expo.out' },
  labelOut: { duration: 0.35, ease: 'power2.in' },
  out: { duration: 0.8, ease: 'expo.inOut' },
};

export const CURTAIN_MODES = ['global', 'off'];

export const PAGE_MODES = ['none', 'fade', 'curtain'];

export function pageMode(page) {
  if (PAGE_MODES.includes(page?.mode)) return page.mode;
  return page?.curtain ? 'curtain' : 'fade';
}

export function curtainForMode(page, own) {
  if (pageMode(page) !== 'curtain' || curtainMode(own) === 'off') return null;
  return page?.mode === 'curtain' ? page.curtain || true : page?.curtain;
}

export const curtainMode = (transition) => (transition?.curtain === 'off' ? 'off' : 'global');

export const curtainFor = (transition, global) =>
  curtainMode(transition) === 'off' ? null : global;

const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

export function normalizeCurtain(raw) {
  if (!raw) return null;
  const c = raw === true ? {} : raw;
  const D = CURTAIN_DEFAULTS;
  const seg = (k) => ({
    ...D[k],
    ...(c[k] || {}),
    duration: Math.max(0, num(c[k]?.duration, D[k].duration)),
  });
  const inn = seg('in');
  const labelIn = seg('labelIn');
  const labelOut = seg('labelOut');
  const outSeg = seg('out');

  const easeMode = c.easeMode === 'individual' ? 'individual' : 'shared';
  const stepEases = [c.in?.ease, c.labelIn?.ease, c.labelOut?.ease, c.out?.ease].filter(
    (e) => typeof e === 'string' && e,
  );
  let sharedEase = typeof c.ease === 'string' && c.ease ? c.ease : null;
  if (!sharedEase) {
    if (stepEases.length && stepEases.every((e) => e === stepEases[0])) sharedEase = stepEases[0];
    else sharedEase = (typeof c.in?.ease === 'string' && c.in.ease) || inn.ease;
  }

  const step = (segObj, own) => ({
    ...segObj,
    ease: easeMode === 'shared' ? sharedEase : typeof own === 'string' && own ? own : sharedEase,
  });

  const textDelay = Math.max(0, num(c.textDelay, inn.duration));
  const textInEnd = textDelay + labelIn.duration;

  const textOutStart = Math.max(0, num(c.textOutStart, textInEnd));
  const textGone = textOutStart + labelOut.duration;
  const outStart = Math.max(0, num(c.outStart, textGone));

  let total = num(c.total, NaN);
  if (!Number.isFinite(total)) total = outStart + outSeg.duration;
  total = Number(Math.max(total, outStart, inn.duration).toFixed(2));

  const outDuration = Number(Math.max(0, total - outStart).toFixed(2));

  return {
    label: c.label !== false,
    easeMode,
    ease: sharedEase,
    in: step(inn, c.in?.ease),
    textDelay,
    labelIn: step(labelIn, c.labelIn?.ease),
    textOutStart,
    labelOut: step(labelOut, c.labelOut?.ease),
    outStart,
    total,
    out: { ...step(outSeg, c.out?.ease), duration: outDuration },
  };
}

export function curtainPlan(cc, hasText = true) {
  const total = Math.max(0.01, num(cc.total, cc.outStart + cc.out.duration));
  const cIn1 = Math.max(0, cc.in.duration);
  const cOut0 = Math.max(cIn1, Math.max(0, num(cc.outStart, cIn1)));
  const cOut1 = total;
  const shut = Math.max(0, cOut0 - cIn1);

  if (!hasText) {
    return {
      total,
      curtainIn: [0, cIn1],
      curtainOut: [cOut0, cOut1],
      textIn: null,
      textOut: null,
      shut,
      stay: 0,
    };
  }

  const tIn0 = Math.max(0, num(cc.textDelay, 0));
  const tIn1 = tIn0 + cc.labelIn.duration;
  const tOut0 = Math.max(0, num(cc.textOutStart, tIn1));
  const tOut1 = tOut0 + cc.labelOut.duration;
  const stay = Math.max(0, tOut0 - tIn1);

  return {
    total,
    curtainIn: [0, cIn1],
    curtainOut: [cOut0, cOut1],
    textIn: [tIn0, tIn1],
    textOut: [tOut0, tOut1],
    shut,
    stay,
  };
}
