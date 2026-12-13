import { CONTENT_DIR, contentRoot } from '../../render/files.js';

export const LANGUAGES = [
  ['en', 'English'],
  ['nl', 'Nederlands'],
  ['de', 'Deutsch'],
  ['fr', 'Français'],
  ['es', 'Español'],
  ['it', 'Italiano'],
];

export function languageOptions(current = '') {
  const list = LANGUAGES.map(([value, label]) => ({ value, label, hint: value }));
  return !current || LANGUAGES.some(([l]) => l === current)
    ? list
    : [...list, { value: current, label: current, hint: current }];
}

export function langHint(lang) {
  const folder = CONTENT_DIR.split('/').pop();
  if (!lang || lang === folder || lang.split('-')[0] === folder) return '';
  return `Uses ${CONTENT_DIR}/ until ${contentRoot()}/${lang}/ exists; the running ewcms dev then picks it up.`;
}
