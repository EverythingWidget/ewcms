import { clone, diff, equal, merge, patch } from './lib/diff.js';

export const KEY = 'ewcms:unsaved';
const FRESH = 60_000;

let leaving = false;
export const keptForReload = () => leaving;

// each file's edits are kept with the copy they started from (`base`)
export function keepUnsaved(store, storage, now = Date.now()) {
  const files = {};
  for (const f of store.dirtyFiles())
    files[f] = { base: store.base[f], ops: diff(store.base[f], store.current[f]) };
  if (!Object.keys(files).length) return false;
  try {
    storage.setItem(KEY, JSON.stringify({ t: now, files }));
  } catch {
    return false;
  }
  leaving = true;
  return true;
}

// Puts the kept edits back on the store's copies from disk. A file that still equals the copy the
// edits started from just gets them; one that changed meanwhile gets a three-way merge, and an edit
// with no clear place is not kept (`conflicts`: the disk version stays).
export function restoreUnsaved(store, storage, now = Date.now()) {
  const none = { touched: [], conflicts: [] };
  let kept = null;
  try {
    kept = JSON.parse(storage.getItem(KEY) || 'null');
    storage.removeItem(KEY);
  } catch {
    return none;
  }
  if (!kept || typeof kept.files !== 'object' || !(now - kept.t < FRESH)) return none;
  const touched = [];
  const conflicts = [];
  store.batch(
    () => {
      for (const [f, { base, ops } = {}] of Object.entries(kept.files)) {
        if (!(f in store.current) || !Array.isArray(ops)) continue;
        const disk = store.current[f];
        let value;
        if (equal(disk, base)) value = patch(disk, ops);
        else {
          const found = [];
          value = merge(clone(base), patch(base, ops), disk, [], found);
          found.forEach((at) => conflicts.push({ file: f, at }));
        }
        if (store.set(f, '', value)) touched.push(f);
      }
    },
    { source: 'restore' },
  );
  return { touched, conflicts };
}
