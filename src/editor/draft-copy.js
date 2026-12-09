import { diff, patch } from './lib/diff.js';

const PREFIX = 'ewcms:draft:';

export const draftKey = (origin, name) => `${PREFIX}${origin}:${name || ''}`;

export function hashOf(data) {
  const s = JSON.stringify(data ?? null);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return `${s.length}:${h.toString(36)}`;
}

export function writeDraft(store, storage, key, { now = Date.now(), page = '' } = {}) {
  const files = {};
  for (const f of store.dirtyFiles())
    files[f] = { base: hashOf(store.base[f]), ops: diff(store.base[f], store.current[f]) };
  const kept = Object.keys(files);
  try {
    if (kept.length) storage.setItem(key, JSON.stringify({ t: now, page, files }));
    else storage.removeItem(key);
  } catch {
    return [];
  }
  return kept;
}

export function readDraft(storage, key) {
  try {
    const d = JSON.parse(storage.getItem(key) || 'null');
    return d && typeof d.files === 'object' && d.files && Object.keys(d.files).length ? d : null;
  } catch {
    return null;
  }
}

export function clearDraft(storage, key) {
  try {
    storage.removeItem(key);
  } catch {
    /* blocked */
  }
}

export function applyDraft(store, draft) {
  const restored = [];
  const skipped = [];
  store.batch(
    () => {
      for (const [f, entry] of Object.entries(draft?.files || {})) {
        const ok =
          f in store.current &&
          entry &&
          Array.isArray(entry.ops) &&
          entry.base === hashOf(store.base[f]);
        if (!ok) skipped.push(f);
        else if (store.set(f, '', patch(store.current[f], entry.ops), { structure: true }))
          restored.push(f);
      }
    },
    { source: 'restore' },
  );
  return { restored, skipped };
}
