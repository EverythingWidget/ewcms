/**
 * In-memory copies of content/*.json with dirty tracking and undo/redo.
 *
 *   base[file]    - the version last loaded from / saved to the source (disk or GitHub)
 *   current[file] - the edited version shown in the preview
 *
 * Every change is { file, ptr, before, after } (after === undefined removes the value).
 * Rapid changes with the same `key` (typing in one field) coalesce into one undo step, until a
 * pause of a second or seal() (the field lost focus, Enter). hold(key) keeps that key coalescing
 * past both, until release() (a colour picker session: open to close is one step).
 * A change marked `structure` (a section or list item added or removed) has the sections it
 * touched rendered again (in place, main.js syncSections): listeners get { structure: true }
 * for it, and for its undo and redo. (Whether the preview loads again is the files' rule:
 * lib/needs-reload.js.) A new change also tells its listeners its values ({ edits: [{ file,
 * ptr, before, after }] }: main.js patches a typed text into the preview with them); an undo,
 * a redo or anything else has no edits.
 */
import { get, set, remove } from './lib/pointer.js';
import { clone, equal, diff, patch } from './lib/diff.js';
import { formatJSON } from './lib/json-format.js';
import { omitDefaults } from '../render/defaults.js';

export function createStore() {
  const base = {};
  const current = {};
  const listeners = new Set();
  let history = [];
  let future = [];
  let batchEntry = null;
  let heldKey = null;

  // a file as Save writes it (defaults left out): what "changed" compares, so a value equal to
  // its default is the same as none (a widget moved back to col 1). Cached until a change to
  // that file (emit): the files change in place
  const tidied = new WeakMap();
  const tidy = (file, data) => {
    if (data === undefined || data === null || typeof data !== 'object') return data;
    if (!tidied.has(data)) tidied.set(data, omitDefaults(file, data));
    return tidied.get(data);
  };
  // per file, until a change to it (emit): is it dirty, how many changes (a keystroke compares
  // and counts its own file again, not every file). stats.compared: files compared (tests)
  const known = new Map();
  const stats = { compared: 0 };
  const facts = (f) => {
    let k = known.get(f);
    if (!k) known.set(f, (k = {}));
    return k;
  };
  const isDirty = (f) => {
    const k = facts(f);
    if (k.dirty === undefined) {
      stats.compared++;
      k.dirty = formatJSON(tidy(f, current[f])) !== formatJSON(tidy(f, base[f]));
    }
    return k.dirty;
  };
  const emit = (files, source, structure = false, edits = null) => {
    const names = [...new Set(files)];
    for (const f of names) {
      known.delete(f);
      if (current[f] && typeof current[f] === 'object') tidied.delete(current[f]);
      if (base[f] && typeof base[f] === 'object') tidied.delete(base[f]);
    }
    listeners.forEach((fn) => fn({ files: names, source, structure, edits }));
  };

  const write = (c, value) => {
    // ptr "" is the whole file (e.g. a source list after adding or deleting an item).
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
    /** Does file#ptr differ from the saved value, defaults left out on both sides? */
    changedAt: (file, ptr) =>
      !equal(get(tidy(file, current[file]), ptr), get(tidy(file, base[file]), ptr)),
    /**
     * Does the item `id` of the list at file#ptr differ from the saved one (found by its id, so
     * deleting or moving another item doesn't mark it)? New: changed.
     */
    changedItem(file, ptr, id) {
      const find = (data) => (get(tidy(file, data), ptr) || []).find((x) => x?.id === id);
      return !equal(find(current[file]), find(base[file]));
    },
    getBase: (file, ptr) => get(base[file], ptr),

    /** Set (or with value === undefined, remove) a value. */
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
    /** Group several set() calls into one undo step (a batch inside a batch joins it). */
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
    /**
     * End the edit session: the next change starts a new undo step even with the same key
     * (main.js calls it when a field loses focus or gets Enter).
     */
    /**
     * Keep `key`'s changes one undo step past a pause and seal() (a colour picker while it is
     * open). release() ends it and seals.
     */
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
    /** The last undo step (an object kept as it is), for "undo this one" (undoToast). */
    lastStep: () => history.at(-1) || null,
    canUndo: () => history.length > 0,
    canRedo: () => future.length > 0,

    /** The files that differ from the saved ones (each compared again only after a change to it). */
    dirtyFiles: () => Object.keys(current).filter(isDirty),
    /** Leaf changes per file, for the "changes" list. */
    changes: (file) => diff(tidy(file, base[file]), tidy(file, current[file])),
    /** Number of unsaved changes over all files (one per changed value), counted per file once per change to it. */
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

    /** The source now holds `files` (after a save): what was sent (default: now) becomes the base. */
    markSaved(files, sent = current) {
      for (const f of files) base[f] = clone(sent[f]);
      emit(files, 'saved');
    },
    /**
     * A newer remote version arrived: make it the base and re-apply our local
     * edits on top of it. Returns the files whose remote differed from our base.
     */
    rebase(remote) {
      const moved = [];
      for (const [f, data] of Object.entries(remote)) {
        // the same once tidied (a Save leaves out defaults): not a change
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
    /**
     * Files that appeared on disk (`files`: { name: data }) and files that are gone
     * (`removed`: names), e.g. after the pages list added, renamed, moved or deleted a page.
     * Not an undo step; undo steps that touched a removed file are dropped.
     */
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
