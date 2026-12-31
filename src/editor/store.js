import { get, set, remove } from './lib/pointer.js';
import { clone, equal, diff, merge } from './lib/diff.js';
import { omitDefaults } from '../render/theme/defaults.js';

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

  const dropHistory = (names) => {
    const touches = (entry) => entry.changes.some((c) => names.includes(c.file));
    const reset = new Set(
      [...history, ...future].filter(touches).flatMap((e) => e.changes.map((c) => c.file)),
    );
    history = history.filter((e) => !touches(e));
    future = future.filter((e) => !touches(e));
    return names.filter((n) => reset.has(n));
  };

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
    replace(files) {
      for (const name of Object.keys(current)) {
        if (!(name in files)) {
          delete base[name];
          delete current[name];
        }
      }
      this.load(files);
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
    // New copies from disk under the unsaved edits. `complete`: `remote` holds every file, so a
    // file missing from it was deleted on disk. History is dropped for the files that changed (its
    // positions may not fit any more) and kept for the others. `conflicts`: edits that had no clear
    // place (the disk version stayed); `gone`: files deleted on disk, `unsaved` if they had edits;
    // `undoReset`: files that had undo or redo steps, now dropped.
    rebase(remote, { complete = false } = {}) {
      const moved = [];
      const conflicts = [];
      const gone = [];
      if (complete)
        for (const f of Object.keys(base)) {
          if (f in remote) continue;
          gone.push({ file: f, unsaved: isDirty(f) });
          delete base[f];
          delete current[f];
        }
      for (const [f, data] of Object.entries(remote)) {
        if (equal(data, base[f]) || equal(tidy(f, data), tidy(f, base[f]))) continue;
        moved.push(f);
        const found = [];
        const merged = merge(base[f], current[f], data, [], found);
        found.forEach((at) => conflicts.push({ file: f, at }));
        base[f] = clone(data);
        current[f] = merged;
      }
      const undoReset = dropHistory([...moved, ...gone.map((g) => g.file)]);
      if (moved.length) emit(moved, 'rebase');
      if (gone.length)
        emit(
          gone.map((g) => g.file),
          'files',
        );
      return { moved, conflicts, gone, undoReset };
    },
    files(files = {}, removed = []) {
      for (const f of removed) {
        delete base[f];
        delete current[f];
      }
      dropHistory([...removed, ...Object.keys(files)]);
      for (const [f, data] of Object.entries(files)) {
        base[f] = clone(data);
        current[f] = clone(data);
      }
      const names = [...Object.keys(files), ...removed];
      if (names.length) emit(names, 'files');
    },
    savedCopies(file, copies) {
      if (!Array.isArray(copies) || !copies.length) return;
      if (!current[file] || typeof current[file] !== 'object') return;
      const saved = clone(base[file] && typeof base[file] === 'object' ? base[file] : {});
      for (const [ptr, value] of copies) {
        set(saved, ptr, clone(value));
        set(current[file], ptr, clone(value));
      }
      base[file] = saved;
      emit([file], 'saved');
    },
    on(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
  return store;
}
