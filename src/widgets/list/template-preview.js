/**
 * The template editor's preview (dev only): an item template (content/templates/tpl-….json)
 * rendered as one List of one sample item on a page of its own, at /__template/<id>/.
 * The sample: the first item of the template's "preview.from" source, else one sample item of
 * a sample source added to the preview's content only (SAMPLE_SOURCE). The List has the template's "preview.columns" (1–6; left out: 1), so the item
 * is as wide as in a List of that many columns (the preview's only: a List keeps its own).
 * Never built: the dev middleware alone serves it.
 */
import { isTemplateId } from '../../render/files.js';

export const TEMPLATE_PREVIEW = '/__template/';
/** The preview's address for template `id`. */
export const templatePreviewPath = (id) => `${TEMPLATE_PREVIEW}${id}/`;
/** The template id of a preview address, '' when it isn't one. */
export function templateOfPath(pathname = '') {
  const m = /^\/__template\/([^/]+)\/$/.exec(pathname);
  return m && isTemplateId(m[1]) ? m[1] : '';
}
/** The synthetic page's id (its file: pages/__template.json, never written). */
export const PREVIEW_PAGE = '__template';

/** The columns a template is previewed in (its preview.columns, 1–6; left out: 1). */
export const previewColumns = (tpl) => {
  const n = tpl?.preview?.columns;
  return Number.isInteger(n) && n >= 1 && n <= 6 ? n : 1;
};

/**
 * The template's "preview" after setting columns to `n` (1, the default, left out;
 * nothing else in preview: the key itself left out).
 */
export function previewWithColumns(preview, n) {
  const cols = Number(n);
  const { columns: _c, ...rest } = preview || {}; // eslint-disable-line no-unused-vars
  const next = Number.isInteger(cols) && cols > 1 ? { ...rest, columns: cols } : rest;
  return Object.keys(next).length ? next : undefined;
}

/** The sample item's source: the template's preview.from, when it has items; '' for none. */
export function sampleSource(content, tpl) {
  const from = typeof tpl?.preview?.from === 'string' ? tpl.preview.from : '';
  const list = from && content?.sources?.[from];
  return Array.isArray(list) && list.some((it) => typeof it?.id === 'string') ? from : '';
}

/** The sample source (no source to take an item from): one item, in the preview's content only. */
export const SAMPLE_SOURCE = '__sample';
export const SAMPLE_ITEM = Object.freeze({ id: 'sample-item', title: 'Sample item' });

/**
 * { route, content } for template `id`'s preview (content: a copy with the synthetic page
 * added), null when there is no such template.
 */
export function templatePreview(content, id) {
  const tpl = isTemplateId(id) && content?.templates?.[id];
  if (!tpl) return null;
  const from = sampleSource(content, tpl);
  const first = from && content.sources[from].find((it) => typeof it?.id === 'string');
  const list = {
    id: 'wdg-tplp',
    type: 'list',
    source: from
      ? { mode: 'item', from, id: first.id }
      : { mode: 'item', from: SAMPLE_SOURCE, id: SAMPLE_ITEM.id },
    config: {
      template: id,
      columns: String(previewColumns(tpl)),
    },
  };
  const page = {
    id: 'pag-tplp',
    title: tpl.name || id,
    sections: [{ id: 'sec-tplp', widgets: [list] }],
  };
  const route = {
    path: templatePreviewPath(id),
    id: PREVIEW_PAGE,
    pid: 'pag-tplp',
    file: `pages/${PREVIEW_PAGE}.json`,
    page: PREVIEW_PAGE,
    title: tpl.name || id,
    description: '',
    noindex: true,
  };
  const sources = from
    ? content.sources
    : { ...content.sources, [SAMPLE_SOURCE]: [{ ...SAMPLE_ITEM }] };
  return {
    route,
    content: { ...content, sources, pages: { ...content.pages, [PREVIEW_PAGE]: page } },
  };
}
