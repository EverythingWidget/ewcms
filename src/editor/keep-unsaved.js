import { diff, patch } from './lib/diff.js';

export const KEY = 'ewcms:unsaved';
const FRESH = 60_000;

let leaving = false;
export const keptForReload = () => leaving;

export function keepUnsaved(store, storage, now = Date.now()) {
  const files = {};
  for (const f of store.dirtyFiles()) files[f] = diff(store.base[f], store.current[f]);
  if (!Object.keys(files).length) return false;
  try {
    storage.setItem(KEY, JSON.stringify({ t: now, files }));
  } catch {
    return false;
  }
  leaving = true;
  return true;
}

export function restoreUnsaved(store, storage, now = Date.now()) {
  let kept = null;
  try {
    kept = JSON.parse(storage.getItem(KEY) || 'null');
    storage.removeItem(KEY);
  } catch {
    return [];
  }
  if (!kept || typeof kept.files !== 'object' || !(now - kept.t < FRESH)) return [];
  const touched = [];
  store.batch(
    () => {
      for (const [f, ops] of Object.entries(kept.files)) {
        if (!(f in store.current) || !Array.isArray(ops)) continue;
        if (store.set(f, '', patch(store.current[f], ops))) touched.push(f);
      }
    },
    { source: 'restore' },
  );
  return touched;
}
