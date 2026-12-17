export const EDIT_PARAM = 'edit';

export const EDITOR_HTML = 'src/editor/index.html';

export function wantsEditor(url, headers = {}) {
  return (
    url.searchParams.has(EDIT_PARAM) &&
    !url.searchParams.has('draft') &&
    headers['sec-fetch-dest'] !== 'iframe'
  );
}

// `at`, `form` and `dialog` come right after the `edit` flag; their slashes stay readable
const FIRST = ['at', 'form', 'dialog'];

export function editorHref(url) {
  const q = new URLSearchParams(url.search);
  q.delete(EDIT_PARAM);
  const lead = FIRST.filter((k) => q.has(k)).map(
    (k) => `&${k}=${encodeURIComponent(q.get(k)).replaceAll('%2F', '/')}`,
  );
  for (const k of FIRST) q.delete(k);
  const rest = q.toString();
  return `${url.pathname}?${EDIT_PARAM}${lead.join('')}${rest ? `&${rest}` : ''}${url.hash}`;
}
