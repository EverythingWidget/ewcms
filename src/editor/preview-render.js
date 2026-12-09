import { previewSections } from '../render/preview-sections.js';
import { splitEdit } from '../render/helpers.js';
import { previewContent } from './lib/preview-content.js';
import { get } from './lib/pointer.js';
import { holdScroll, swapSections, swapWidget } from './layout-sync.js';
import busyCss from './styles/_busy.scss?raw';

/** The HTML of the sections `ids` of `file` as the page at `path` shows them: { html } | { error }. */
export const previewHtml = (store, media, { path, file, ids }) =>
  previewSections(previewContent(store.current, media), {
    path,
    file,
    data: store.current[file],
    ids,
  });

/** Image keys of media.busy (still being sized) that the sections `ids` of `doc` use. */
export function busyIn(doc, ids, busy = {}) {
  const keys = Object.keys(busy);
  if (!keys.length) return [];
  const used = JSON.stringify((doc?.sections || []).filter((s) => ids.includes(s?.id)));
  return keys.filter((k) => used.includes(JSON.stringify(k)));
}

const BUSY_OVERLAY = 'busy--preview';

/**
 * The busy spinner over one preview image (inside the preview iframe). The image's parent is
 * the positioning box; a parent that isn't positioned gets `relative` while the spinner is there.
 */
function addBusyOverlay(img) {
  const host = img.parentElement;
  if (!host || [...host.children].some((c) => c.classList.contains(BUSY_OVERLAY))) return;
  const doc = img.ownerDocument;
  if (!doc.getElementById('busy-style')) {
    const style = doc.createElement('style');
    style.id = 'busy-style';
    style.textContent = busyCss;
    doc.head.append(style);
  }
  if ((doc.defaultView?.getComputedStyle?.(host)?.position ?? 'static') === 'static') {
    host.style.position = 'relative';
    host.dataset.busyHost = '';
  }
  const overlay = doc.createElement('span');
  overlay.className = `busy busy--overlay busy--lg ${BUSY_OVERLAY}`;
  overlay.setAttribute('role', 'status');
  overlay.setAttribute('aria-label', 'Busy');
  const spinner = doc.createElement('i');
  spinner.className = 'busy__spinner';
  spinner.setAttribute('aria-hidden', 'true');
  overlay.append(spinner);
  // over the image only, not a caption beside it in the same parent
  const h = host.getBoundingClientRect();
  const i = img.getBoundingClientRect();
  Object.assign(overlay.style, {
    inset: 'auto',
    left: `${i.left - h.left}px`,
    top: `${i.top - h.top}px`,
    width: `${i.width}px`,
    height: `${i.height}px`,
  });
  host.append(overlay);
}

/** Removes the preview's busy spinners whose image is no longer busy. */
function clearBusyOverlays(doc, store, busy) {
  for (const overlay of doc.querySelectorAll(`.${BUSY_OVERLAY}`)) {
    const img = overlay.parentElement?.querySelector('img[data-edit-type="image"]');
    const { file, ptr } = splitEdit(img?.getAttribute('data-edit') || '');
    if (img && busy[get(store.current[file], ptr)]) continue;
    const host = overlay.parentElement;
    overlay.remove();
    if (host?.dataset.busyHost !== undefined) {
      host.style.position = '';
      delete host.dataset.busyHost;
    }
  }
}

/**
 * Shows each busy image in the preview at once: its <img> gets the upload's local copy and the
 * busy spinner over it. Spinners of images that are no longer busy are removed.
 */
function showBusy(doc, root, store, busy) {
  clearBusyOverlays(doc, store, busy);
  for (const el of root.querySelectorAll('img[data-edit-type="image"]')) {
    const { file, ptr } = splitEdit(el.getAttribute('data-edit') || '');
    const url = busy[get(store.current[file], ptr)];
    if (!url) continue;
    el.removeAttribute('srcset');
    el.setAttribute('src', url);
    addBusyOverlay(el);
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
  if (busyIn(data, ids, media.busy).length) {
    showBusy(doc, root, store, media.busy);
    return { held: true };
  }
  clearBusyOverlays(doc, store, media.busy);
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
