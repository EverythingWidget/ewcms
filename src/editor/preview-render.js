import { previewSections } from '../render/preview-sections.js';
import { splitEdit } from '../render/helpers.js';
import { previewContent } from './lib/preview-content.js';
import { get } from './lib/pointer.js';
import { holdScroll, swapSections, swapWidget } from './layout-sync.js';

/** The HTML of the sections `ids` of `file` as the page at `path` shows them: { html } | { error }. */
export const previewHtml = (store, media, { path, file, ids }) =>
  previewSections(previewContent(store.current, media), {
    path,
    file,
    data: store.current[file],
    ids,
  });

/** Image keys of media.pending (still being sized) that the sections `ids` of `doc` use. */
export function pendingIn(doc, ids, pending = {}) {
  const keys = Object.keys(pending);
  if (!keys.length) return [];
  const used = JSON.stringify((doc?.sections || []).filter((s) => ids.includes(s?.id)));
  return keys.filter((k) => used.includes(JSON.stringify(k)));
}

/** Shows each pending image in the preview at once: its <img> gets the upload's local copy. */
function showPending(root, store, pending) {
  for (const el of root.querySelectorAll('img[data-edit-type="image"]')) {
    const { file, ptr } = splitEdit(el.getAttribute('data-edit') || '');
    const url = pending[get(store.current[file], ptr)];
    if (!url) continue;
    el.removeAttribute('srcset');
    el.setAttribute('src', url);
  }
}

/**
 * Renders the sections `ids` of the page `root` shows, in the editor (the same renderSection as
 * the dev server's pages), and swaps them in; only `only`'s element when just that widget
 * changed. A section using an image whose sizes are still being made is not swapped: its
 * <img> shows the upload, and { held } says to render it again once the sizes exist.
 * `swapped(kind)` runs right after the swap, while the scroll is still held (a remount).
 * { swapped: 'widget' | 'sections' } | { held: true } | { error }.
 */
export function renderPreview({ doc, store, media, root, path, ids, only = null, swapped }) {
  const file = root.dataset.pageFile;
  const data = store.current[file];
  if (pendingIn(data, ids, media.pending).length) {
    showPending(root, store, media.pending);
    return { held: true };
  }
  const { html, error } = previewHtml(store, media, { path, file, ids });
  if (error) return { error };
  const release = holdScroll(doc);
  try {
    const kind = only && swapWidget(doc, store, html, root, only) ? 'widget' : 'sections';
    if (kind === 'sections') swapSections(doc, store, html, root);
    swapped?.(kind);
    return { swapped: kind };
  } finally {
    release();
  }
}
