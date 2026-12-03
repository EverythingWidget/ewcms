/**
 * The link field's four kinds (LinkField.svelte): Page, Phone, Email, URL. The kind is never
 * stored: it is read off the link ({ page } | { item } | [{ property }] a Page; { href: "tel:…" } a
 * Phone; { href: "mailto:…" } an Email; any other { href } a URL, paths and #anchors too), and
 * Phone and Email take only the number or address, the prefix is added on save. So a link is
 * written as it always was (src/render/hrefs.js): no new key, no change of format.
 */
import { isWhole } from '../../render/layout/elements.js';
import { linkKind } from '../../render/hrefs.js';

export const LINK_MODES = [
  { value: 'page', text: 'Page' },
  { value: 'phone', text: 'Phone' },
  { value: 'email', text: 'Email' },
  { value: 'url', text: 'URL' },
];

const PREFIX = { phone: /^tel:/i, email: /^mailto:/i };
const SCHEME = { phone: 'tel:', email: 'mailto:' };

/**
 * The kind a link is: 'page' | 'phone' | 'email' | 'url'. An empty or missing link
 * (`undefined`, no kind, `{ href: "" }`) is Page; pass `empty` (the text toolbar's new
 * link and a draft preview address: `'url'`) to open those on another tab instead.
 */
export function modeOf(value, empty = 'page') {
  if (isWhole(value)) return 'page';
  const kind = linkKind(value);
  if (kind !== 'href') return kind ? 'page' : empty;
  const href = String(value.href ?? '').trim();
  if (!href) return empty;
  return PREFIX.phone.test(href) ? 'phone' : PREFIX.email.test(href) ? 'email' : 'url';
}

/** Is there no address yet: no link, or an { href } with nothing (or only tel: / mailto:) in it. */
export function isBlank(value) {
  if (isWhole(value)) return false;
  const kind = linkKind(value);
  if (!kind) return true;
  if (kind !== 'href') return false;
  return !typedText(modeOf(value), value);
}

/** What the input of `mode` shows for `value`: the number or address without its prefix; '' when `value` is another kind. */
export function typedText(mode, value) {
  if (mode === 'page' || linkKind(value) !== 'href' || modeOf(value) !== mode) return '';
  const href = String(value.href ?? '').trim();
  return mode === 'url' ? href : href.replace(PREFIX[mode], '').trim();
}

/**
 * The link for `text` typed in the input of `mode`: { href } with tel: / mailto: added (never
 * twice). Nothing typed: undefined (no link) when `empty`, else { href: '' }.
 */
export function linkOfText(mode, text, empty = false) {
  const t = String(text ?? '').trim();
  const bare = mode === 'url' ? t : t.replace(PREFIX[mode], '').trim();
  if (!bare) return empty ? undefined : { href: '' };
  return { href: mode === 'url' ? t : `${SCHEME[mode]}${bare}` };
}
