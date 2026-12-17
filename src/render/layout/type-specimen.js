import { LINE_STYLES } from '../text.js';

export const TYPE_SPECIMEN = '/__type/';
export const isTypeSpecimen = (pathname = '') => pathname === TYPE_SPECIMEN;
export const SPECIMEN_PAGE = '__type';

export function specimenPage() {
  const widgets = LINE_STYLES.map(([style, label, tag], i) => ({
    id: `wdg-${style}`,
    type: 'text',
    body: [{ style, text: [{ t: `${label} · ${tag.toUpperCase()}` }] }],
    layout: {
      base:
        i === 0
          ? { col: 1, span: 120, row: 1 }
          : { col: 1, span: 120, link: { to: `wdg-${LINE_STYLES[i - 1][0]}`, gap: 4 } },
    },
  }));
  return { id: 'pag-type', sections: [{ id: 'sec-type', width: 'full', widgets }] };
}

export function typeSpecimen(content) {
  const route = {
    path: TYPE_SPECIMEN,
    id: SPECIMEN_PAGE,
    pid: 'pag-type',
    file: `pages/${SPECIMEN_PAGE}.json`,
    page: SPECIMEN_PAGE,
    title: 'Typography',
    description: '',
    noindex: true,
  };
  const pages = { ...content?.pages, [SPECIMEN_PAGE]: specimenPage() };
  return { route, content: { ...content, pages } };
}
