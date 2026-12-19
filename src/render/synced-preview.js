import { isSyncedId, syncedFile } from './content/files.js';

export const SYNCED_PREVIEW = '/__synced/';
export const syncedPreviewPath = (id) => `${SYNCED_PREVIEW}${id}/`;
export function syncedOfPath(pathname = '') {
  const m = /^\/__synced\/([^/]+)\/$/.exec(pathname);
  return m && isSyncedId(m[1]) ? m[1] : '';
}
export const SYNCED_PAGE = '__synced';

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
