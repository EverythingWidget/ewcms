export const EDIT_PARAM = 'edit';

export const EDITOR_HTML = 'src/editor/index.html';

export function wantsEditor(url, headers = {}) {
  return (
    url.searchParams.has(EDIT_PARAM) &&
    !url.searchParams.has('draft') &&
    headers['sec-fetch-dest'] !== 'iframe'
  );
}

export function editorHref(url) {
  const q = new URLSearchParams(url.search);
  q.delete(EDIT_PARAM);
  const rest = q.toString();
  return `${url.pathname}?${EDIT_PARAM}${rest ? `&${rest}` : ''}${url.hash}`;
}
