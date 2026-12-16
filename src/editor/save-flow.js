// Saving and what goes with it: Save, the renamed-item follow, the content on disk (loading it
// again, changes made outside the editor) and the local copy of unsaved edits.
import { editsLanded, ui } from './svelte/state/ui.svelte.js';
import { toast } from './svelte/state/toasts.svelte.js';
import { media } from './svelte/state/media.svelte.js';
import { plural } from './lib/format.js';
import { ROUTES, SITE, sourceIdOf } from '../render/files.js';
import {
  itemMoves,
  moveLinks,
  moveRedirects,
  pruneRedirects,
  redirectsOf,
  sitePaths,
} from '../render/redirects.js';
import { compile } from './lib/pointer.js';
import { conflictToast } from './lib/conflict-toast.js';
import { flushPendingCommits } from './lib/commit-delay.js';
import { needsReload, routesFile, routesKey, siteKey } from './lib/needs-reload.js';
import { applyDraft, clearDraft, draftKey, readDraft, writeDraft } from './draft-copy.js';
import {
  closeDialog,
  isOpen,
  openSaveFailed,
  openUnsavedEdits,
} from './svelte/dialogs/dialogs.svelte.js';

/**
 * `data` is the data layer (load, status, save); `storage` the browser's localStorage, where the
 * copy of the unsaved edits goes (keyed by `origin` and the site), written again when the browser
 * window `win` is left; `delays` are the debounces.
 */
export function createSaveFlow({
  store,
  bridge,
  data,
  storage,
  win,
  origin,
  delays: { copy: copyDelay = 400, disk: diskDelay = 200 } = {},
}) {
  async function loadSite() {
    const loaded = await data.load();
    media.manifest = loaded.media || {};
    media.images = loaded.images || {};
    media.r2 = !!loaded.r2;
    // the other languages' paths, fresh with every load (a slug rename moves them)
    ui.otherPaths = Array.isArray(loaded.otherPaths) ? loaded.otherPaths : [];
    return loaded;
  }

  async function refreshStatus() {
    try {
      ui.pub = await data.status();
    } catch (err) {
      ui.pub = { error: err.message, files: [], ahead: 0 };
    }
  }

  function movedToast({ links = 0, added = [], broken = 0, pruned = [] }) {
    const done = [
      links && `${plural(links, 'link')} updated`,
      added.length && `${plural(added.length, 'redirect')} added (Site settings › Redirects)`,
    ].filter(Boolean);
    if (done.length) toast(done.join(', '), { kind: 'ok', files: added.length ? [ROUTES] : [] });
    if (broken)
      toast(`${plural(broken, 'link')} still point at the deleted page`, {
        kind: 'info',
        timeout: 10000,
      });
    if (pruned.length)
      toast(
        `Removed ${plural(pruned.length, 'redirect')} from a page that exists: ${pruned.map((r) => r.from).join(', ')}`,
        { kind: 'info', timeout: 10000, files: [ROUTES] },
      );
  }

  function followItems() {
    if (!store.dirtyFiles().some(sourceIdOf) || !store.current[ROUTES]) return null;
    const moves = itemMoves(store.base, store.current);
    if (!moves.size) return null;
    const { edits } = moveLinks(store.current, moves);
    const moved = moveRedirects(redirectsOf(store.current), moves);
    const { list, pruned } = pruneRedirects(moved.list, sitePaths(store.current, ui.otherPaths));
    store.batch(
      () => {
        for (const e of edits) store.set(e.file, compile(e.parts), e.value);
        store.set(ROUTES, '/redirects', list);
      },
      { source: 'panel' },
    );
    return { links: edits.length, added: moved.added, pruned, moves };
  }

  async function save({ quiet = false } = {}) {
    await editsLanded();
    const followed = ui.saving ? null : followItems();
    const dirty = store.dirtyFiles();
    if (!dirty.length) return true;
    if (ui.saving) return false;
    ui.saving = true;
    try {
      const sent = Object.fromEntries(dirty.map((f) => [f, structuredClone(store.current[f])]));
      const reload = needsReload(dirty, {
        routes:
          dirty.some(routesFile) && routesKey(store.base) !== routesKey({ ...store.base, ...sent }),
        site: dirty.includes(SITE) && siteKey(store.base) !== siteKey({ ...store.base, ...sent }),
      });
      await data.save(sent);
      // Saved first: markSaved emits, and the badge must not flash "Unsaved changes" (G16)
      ui.saved = true;
      store.markSaved(dirty, sent);
      saves++;
      ui.saved = !store.dirtyFiles().length;
      if (isOpen('saveFailed')) closeDialog('saveFailed');
      flushDraft();
      const moved = followed?.moves.get(ui.path);
      if (moved) bridge.navigate(moved);
      else if (reload && bridge.path()) bridge.reload();
      if (!quiet) toast('Saved', { kind: 'ok', files: dirty, note: '(draft, not published)' });
      if (followed) movedToast(followed);
      ui.status = `Saved ${plural(dirty.length, 'file')} · ${new Date().toLocaleTimeString()}`;
      return true;
    } catch (err) {
      openSaveFailed({ message: err.message, files: dirty });
      flushDraft();
      return false;
    } finally {
      ui.saving = false;
      refreshStatus();
    }
  }

  let diskTimer = 0;
  let saves = 0;
  let diskContent = false;
  function onDiskChange({ content, external }) {
    if (!external) return;
    diskContent ||= content;
    clearTimeout(diskTimer);
    diskTimer = setTimeout(async () => {
      const reloadStore = diskContent;
      diskContent = false;
      if (reloadStore) {
        try {
          let files;
          for (let tries = 0; tries < 3 && !files; tries++) {
            const before = saves;
            const loaded = (await loadSite()).files;
            if (before === saves && !ui.saving) files = loaded;
            else await new Promise((r) => setTimeout(r, 300));
          }
          const { moved, conflicts, gone, undoReset } = files
            ? store.rebase(files, { complete: true })
            : { moved: [], conflicts: [], gone: [], undoReset: [] };
          if (moved.length)
            toast('Changed on disk', { files: moved, note: 'unsaved edits kept on top' });
          if (undoReset.length)
            toast('Undo was reset', { files: undoReset, note: 'it changed on disk' });
          if (conflicts.length) toast(...conflictToast(conflicts));
          const lost = gone.filter((g) => g.unsaved).map((g) => g.file);
          if (lost.length)
            toast('Deleted on disk', {
              kind: 'error',
              timeout: 0,
              files: lost,
              note: 'its unsaved edits are gone',
            });
          refreshStatus();
        } catch (err) {
          toast(`Could not reload content: ${err.message}`, { kind: 'error' });
        }
      }
      if (bridge.path()) bridge.reload();
    }, diskDelay);
  }

  let draftAt = '';
  let offering = false;
  let copyTimer = 0;
  function flushDraft() {
    clearTimeout(copyTimer);
    if (!draftAt || offering) return;
    flushPendingCommits();
    // the key follows the site's name: a renamed site is looked up under its new name on restart
    const key = draftKey(origin, store.base[SITE]?.name);
    if (key !== draftAt) {
      clearDraft(storage, draftAt);
      draftAt = key;
    }
    writeDraft(store, storage, draftAt, { page: ui.path || '' });
  }
  function keepCopy() {
    store.on(() => {
      clearTimeout(copyTimer);
      copyTimer = setTimeout(flushDraft, copyDelay);
    });
    win.addEventListener('pagehide', flushDraft);
  }
  let afterRestore = () => {};
  function offerDraft(kept, { afterRestore: after = () => {} } = {}) {
    afterRestore = after;
    draftAt = draftKey(origin, store.base[SITE]?.name);
    const draft = kept.length ? null : readDraft(storage, draftAt);
    if (!draft) return;
    offering = true;
    openUnsavedEdits({
      t: draft.t,
      page: draft.page || '',
      files: Object.keys(draft.files),
      onrestore: restoreDraft,
      ondiscard: discardDraft,
    });
  }
  function restoreDraft() {
    const draft = readDraft(storage, draftAt);
    offering = false;
    if (!draft) return;
    const { restored, skipped } = applyDraft(store, draft);
    flushDraft();
    refreshStatus();
    afterRestore();
    if (restored.length)
      toast('Unsaved edits restored', { files: restored, note: 'Ctrl+S saves them' });
    if (skipped.length)
      toast('Not restored: changed since', { kind: 'error', timeout: 0, files: skipped });
  }
  function discardDraft() {
    offering = false;
    clearDraft(storage, draftAt);
    flushDraft();
  }

  return {
    loadSite,
    refreshStatus,
    movedToast,
    save,
    onDiskChange,
    flushDraft,
    keepCopy,
    offerDraft,
  };
}
