import { get, set, remove } from './lib/pointer.js';
import { clone, equal, diff, patch } from './lib/diff.js';
import { omitDefaults } from '../render/defaults.js';

export function createStore() {
  const base = {};
  const current = {};
  const listeners = new Set();
  let history = [];
  let future = [];
  let batchEntry = null;
  let heldKey = null;

  const tidied = new WeakMap();
  const tidy = (file, data) => {
    if (data === undefined || data === null || typeof data !== 'object') return data;
    if (!tidied.has(data)) tidied.set(data, omitDefaults(file, data));
    return tidied.get(data);
  };
  const known = new Map();
  const stats = { compared: 0 };
  const facts = (f) => {
    let k = known.get(f);
    if (!k) known.set(f, (k = {}));
    return k;
  };
  // The saved copy's comparable form: tidied once per file while it is the saved copy (it only
  // changes on save, load, rebase or a file change), not on every keystroke. A file is unsaved
  // when its tidied current copy differs from it, compared as data (same meaning as the saved
  // text: changed-and-back and default-only differences are clean).
  const savedForms = new WeakMap();
  const savedForm = (f) => {
    const b = base[f];
    if (!b || typeof b !== 'object') return tidy(f, b);
    if (!savedForms.has(b)) savedForms.set(b, tidy(f, b));
    return savedForms.get(b);
  };
  const isDirty = (f) => {
    const k = facts(f);
    if (k.dirty === undefined) {
      stats.compared++;
      k.dirty = !equal(tidy(f, current[f]), savedForm(f));
    }
    return k.dirty;
  };
  const emit = (files, source, structure = false, edits = null) => {
    const names = [...new Set(files)];
    for (const f of names) {
      known.delete(f);
      if (current[f] && typeof current[f] === 'object') tidied.delete(current[f]);
    }
    listeners.forEach((fn) => fn({ files: names, source, structure, edits }));
  };

  const write = (c, value) => {
    if (c.ptr === '') current[c.file] = clone(value);
    else if (value === undefined) remove(current[c.file], c.ptr, { keep: c.keep || 0 });
    else set(current[c.file], c.ptr, clone(value));
  };

  function commitEntry(entry, { source } = {}) {
    const last = history.at(-1);
    if (
      entry.key &&
      last &&
      last.key === entry.key &&
      !last.sealed &&
      (entry.key === heldKey || Date.now() - last.t < 1000) &&
      last.changes.length === 1 &&
      entry.changes.length === 1
    ) {
      last.changes[0].after = entry.changes[0].after;
      last.t = Date.now();
    } else history.push(entry);
    if (history.length > 300) history.shift();
    future = [];
    emit(
      entry.changes.map((c) => c.file),
      source,
      entry.structure,
      entry.changes.map(({ file, ptr, before, after }) => ({ file, ptr, before, after })),
    );
  }

  const store = {
    base,
    current,
    load(files) {
      for (const [name, data] of Object.entries(files)) {
        base[name] = clone(data);
        current[name] = clone(data);
      }
      history = [];
      future = [];
      emit(Object.keys(files), 'load');
    },
    get: (file, ptr) => get(current[file], ptr),
    changedAt: (file, ptr) =>
      !equal(get(tidy(file, current[file]), ptr), get(tidy(file, base[file]), ptr)),
    changedItem(file, ptr, id) {
      const find = (data) => (get(tidy(file, data), ptr) || []).find((x) => x?.id === id);
      return !equal(find(current[file]), find(base[file]));
    },
    getBase: (file, ptr) => get(base[file], ptr),

    set(file, ptr, value, { key, keep = 0, source, structure = false } = {}) {
      const before = clone(get(current[file], ptr));
      if (equal(before, value)) return false;
      const change = { file, ptr, before, after: clone(value), keep };
      write(change, value);
      if (batchEntry) {
        batchEntry.changes.push(change);
        batchEntry.structure ||= structure;
      } else commitEntry({ changes: [change], key, t: Date.now(), structure }, { source });
      return true;
    },
    remove(file, ptr, opts) {
      return store.set(file, ptr, undefined, opts);
    },
    batch(fn, { source } = {}) {
      if (batchEntry) return void fn();
      batchEntry = { changes: [], t: Date.now() };
      try {
        fn();
      } finally {
        const entry = batchEntry;
        batchEntry = null;
        if (entry.changes.length) commitEntry(entry, { source });
      }
    },
    undo() {
      const entry = history.pop();
      if (!entry) return false;
      [...entry.changes].reverse().forEach((c) => write(c, c.before));
      future.push(entry);
      emit(
        entry.changes.map((c) => c.file),
        'undo',
        entry.structure,
      );
      return true;
    },
    redo() {
      const entry = future.pop();
      if (!entry) return false;
      entry.changes.forEach((c) => write(c, c.after));
      history.push(entry);
      emit(
        entry.changes.map((c) => c.file),
        'redo',
        entry.structure,
      );
      return true;
    },
    hold(key) {
      heldKey = key || null;
    },
    release() {
      const key = heldKey;
      heldKey = null;
      const last = history.at(-1);
      if (last && last.key === key) last.sealed = true;
    },
    seal() {
      const last = history.at(-1);
      if (last && last.key !== heldKey) last.sealed = true;
    },
    lastStep: () => history.at(-1) || null,
    canUndo: () => history.length > 0,
    canRedo: () => future.length > 0,

    dirtyFiles: () => Object.keys(current).filter(isDirty),
    changes: (file) => diff(tidy(file, base[file]), tidy(file, current[file])),
    changeCount() {
      let n = 0;
      for (const f of Object.keys(current)) {
        if (!isDirty(f)) continue;
        const k = facts(f);
        k.count ??= store.changes(f).length;
        n += k.count;
      }
      return n;
    },
    stats,

    markSaved(files, sent = current) {
      for (const f of files) base[f] = clone(sent[f]);
      emit(files, 'saved');
    },
    rebase(remote) {
      const moved = [];
      for (const [f, data] of Object.entries(remote)) {
        if (equal(data, base[f]) || equal(tidy(f, data), tidy(f, base[f]))) continue;
        moved.push(f);
        const ops = diff(base[f], current[f]);
        base[f] = clone(data);
        current[f] = patch(data, ops);
      }
      if (moved.length) {
        history = [];
        future = [];
        emit(moved, 'rebase');
      }
      return moved;
    },
    files(files = {}, removed = []) {
      for (const f of removed) {
        delete base[f];
        delete current[f];
      }
      const touches = (entry) => entry.changes.some((c) => removed.includes(c.file));
      history = history.filter((e) => !touches(e));
      future = future.filter((e) => !touches(e));
      for (const [f, data] of Object.entries(files)) {
        base[f] = clone(data);
        current[f] = clone(data);
      }
      const names = [...Object.keys(files), ...removed];
      if (names.length) emit(names, 'files');
    },
    on(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
  return store;
}
