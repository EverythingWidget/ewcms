import { isTemplateId } from '../../render/content/files.js';

export const TEMPLATE_PREVIEW = '/__template/';
export const templatePreviewPath = (id) => `${TEMPLATE_PREVIEW}${id}/`;
export function templateOfPath(pathname = '') {
  const m = /^\/__template\/([^/]+)\/$/.exec(pathname);
  return m && isTemplateId(m[1]) ? m[1] : '';
}
export const PREVIEW_PAGE = '__template';

export const previewColumns = (tpl) => {
  const n = tpl?.preview?.columns;
  return Number.isInteger(n) && n >= 1 && n <= 6 ? n : 1;
};

export function previewWithColumns(preview, n) {
  const cols = Number(n);
  const { columns: _c, ...rest } = preview || {}; // eslint-disable-line no-unused-vars
  const next = Number.isInteger(cols) && cols > 1 ? { ...rest, columns: cols } : rest;
  return Object.keys(next).length ? next : undefined;
}

export function sampleSource(content, tpl) {
  const from = typeof tpl?.preview?.from === 'string' ? tpl.preview.from : '';
  const list = from && content?.sources?.[from];
  return Array.isArray(list) && list.some((it) => typeof it?.id === 'string') ? from : '';
}

export const SAMPLE_SOURCE = '__sample';
export const SAMPLE_ITEM = Object.freeze({ id: 'sample-item', title: 'Sample item' });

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
