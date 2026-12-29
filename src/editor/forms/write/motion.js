import { BACKDROP_DEFAULTS } from '../../../render/backdrop.js';
import { DEFAULT_TIMING } from '../../../render/layout/motion.js';
import { keepFor } from '../../lib/keep-for.js';
import { setCurtainMode } from '../../lib/curtain-mode.js';

export function writeWidgetAnimation(live, f, value) {
  const ptr = f.ptr;
  if (!value) live.store.remove(f.file, ptr, { keep: 4, source: 'motion-structure' });
  else {
    const motion = live.get(f.file, ptr);
    const next =
      motion && typeof motion === 'object' ? { ...motion, animation: value } : { animation: value };
    live.store.set(f.file, ptr, next, { source: 'motion-structure' });
  }
}

export function writeAnimAnimation(live, f, value, ctx) {
  ctx.setAnimation?.(value);
}

export function writeCurtain(live, f, value, ctx) {
  if (f.pointer === '/ease') return ctx.edit?.setSharedEase?.(value);
  if (f.type === 'ease') return ctx.edit?.setStepEase?.(f.pointer, value);
  ctx.edit?.setField?.(String(f.pointer || '').replace(/^\//, ''), value);
}

export function writeBackdrop(live, f, value) {
  const key = String(f.pointer || f.ptr || '')
    .split('/')
    .pop();
  let next = value;
  if (key === 'shade') next = Math.round(Number(value)) / 100;
  if (next === BACKDROP_DEFAULTS[key]) live.store.remove(f.file, f.ptr, { source: 'panel' });
  else live.store.set(f.file, f.ptr, next, { source: 'panel', key: `backdrop:${f.file}${f.ptr}` });
}

export function writeBackdropImage(live, f, value) {
  if (value) return live.store.set(f.file, f.ptr, value, { source: 'panel' });
  const parts = String(f.ptr || '').split('/');
  const i = Number(parts.at(-1));
  const list = [...(live.get(f.file, '/backdrop/images') || [])];
  if (!Number.isInteger(i) || i < 0) return;
  list.splice(i, 1);
  live.store.set(f.file, '/backdrop/images', list, { source: 'panel' });
}

export function writeMotion(live, f, value) {
  live.store.set(f.file, f.ptr, value, {
    key: `anim:${f.ptr}`,
    keep: f.keep ?? keepFor('animation'),
    source: 'motion',
  });
}

export function writeMotionDefault(live, f, value) {
  const key = String(f.pointer || '')
    .split('/')
    .pop();
  let next = value;
  if (next === '' || next === undefined || next === null) next = undefined;
  else if (DEFAULT_TIMING[key] === 'seconds') {
    next = Number(next);
    if (!Number.isFinite(next) || next < 0) return;
  } else next = String(next);
  live.store.set(f.file, f.ptr, next, {
    key: `text:${f.file}#${f.ptr}`,
    source: 'panel',
  });
}

export function writePageCurtainMode(live, f, value) {
  setCurtainMode(live.store, { file: f.file, ptr: f.ptr }, value);
}

export function writePageCurtainText(live, f, value) {
  const next = f.omitEmpty && value === '' ? undefined : value;
  live.store.set(f.file, f.ptr, next, {
    source: 'panel',
    key: `curtain-text:${f.edit}`,
  });
}
