import { isWhole } from '../../render/layout/segments.js';
import { linkKind } from '../../render/hrefs.js';

export const LINK_MODES = [
  { value: 'page', text: 'Page' },
  { value: 'phone', text: 'Phone' },
  { value: 'email', text: 'Email' },
  { value: 'url', text: 'URL' },
  { value: 'file', text: 'File' },
];

const PREFIX = { phone: /^tel:/i, email: /^mailto:/i };
const SCHEME = { phone: 'tel:', email: 'mailto:' };

export function modeOf(value, empty = 'page') {
  if (isWhole(value)) return 'page';
  const kind = linkKind(value);
  if (kind === 'file') return 'file';
  if (kind !== 'href') return kind ? 'page' : empty;
  const href = String(value.href ?? '').trim();
  if (!href) return empty;
  return PREFIX.phone.test(href) ? 'phone' : PREFIX.email.test(href) ? 'email' : 'url';
}

export function isBlank(value) {
  if (isWhole(value)) return false;
  const kind = linkKind(value);
  if (!kind) return true;
  if (kind === 'file') return !String(value.file ?? '').trim();
  if (kind !== 'href') return false;
  return !typedText(modeOf(value), value);
}

export function typedText(mode, value) {
  if (mode === 'page' || linkKind(value) !== 'href' || modeOf(value) !== mode) return '';
  const href = String(value.href ?? '').trim();
  return mode === 'url' ? href : href.replace(PREFIX[mode], '').trim();
}

export function keepNewTab(next, stored) {
  return linkKind(next) && typeof stored?.newTab === 'boolean'
    ? { ...next, newTab: stored.newTab }
    : next;
}

export function linkOfText(mode, text, empty = false) {
  const t = String(text ?? '').trim();
  const bare = mode === 'url' ? t : t.replace(PREFIX[mode], '').trim();
  if (!bare) return empty ? undefined : { href: '' };
  return { href: mode === 'url' ? t : `${SCHEME[mode]}${bare}` };
}
