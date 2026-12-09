/**
 * A synced section's own view in the editor (dev only): its one section on a page of its own, at
 * /__synced/<id>/, the page's file the synced section's (content/en/synced/sy-….json), so what is
 * picked and edited there is the synced section itself and every page that shows it follows.
 * Never built: the dev middleware alone serves it (like the item template's /__template/<id>/).
 */
import { isSyncedId, syncedFile } from './files.js';

export const SYNCED_PREVIEW = '/__synced/';
/** The view's address for synced section `id`. */
export const syncedPreviewPath = (id) => `${SYNCED_PREVIEW}${id}/`;
/** The synced section id of a view's address, '' when it isn't one. */
export function syncedOfPath(pathname = '') {
  const m = /^\/__synced\/([^/]+)\/$/.exec(pathname);
  return m && isSyncedId(m[1]) ? m[1] : '';
}
/** The synthetic page's id (never a file: route.file is the synced section's). */
export const SYNCED_PAGE = '__synced';

/**
 * { route, content } for synced section `id`'s view (content: a copy with the synthetic page
 * added; `doc`: its data when given, else content.synced[id]), null when there is none.
 */
export function syncedPreview(content, id, doc = content?.synced?.[id]) {
  if (!isSyncedId(id) || !doc) return null;
  const title = doc.name || id;
  const page = {
    id: 'pag-syncp',
    title,
    sections: Array.isArray(doc.sections) ? doc.sections : [],
  };
  const route = {
    path: syncedPreviewPath(id),
    id: SYNCED_PAGE,
    pid: 'pag-syncp',
    page: SYNCED_PAGE,
    file: syncedFile(id),
    title,
    description: '',
    noindex: true,
  };
  return { route, content: { ...content, pages: { ...content.pages, [SYNCED_PAGE]: page } } };
}
