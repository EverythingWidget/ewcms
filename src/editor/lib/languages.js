import { CONTENT_DIR, contentRoot } from '../../render/content/files.js';

export const LANGUAGES = [
  ['en', 'English'],
  ['nl', 'Nederlands'],
  ['de', 'Deutsch'],
  ['fr', 'Français'],
  ['es', 'Español'],
  ['it', 'Italiano'],
];

export const listedLanguages = (languages) =>
  Array.isArray(languages) && languages.length > 1 ? languages.map(String) : null;

export const languageLabel = (languages) =>
  listedLanguages(languages) ? 'Default language' : 'Language';

export function languageOptions(current = '', languages) {
  const listed = listedLanguages(languages);
  if (listed)
    return listed.map((value) => ({
      value,
      label: LANGUAGES.find(([l]) => l === value)?.[1] ?? value,
      hint: value,
    }));
  const list = LANGUAGES.map(([value, label]) => ({ value, label, hint: value }));
  return !current || LANGUAGES.some(([l]) => l === current)
    ? list
    : [...list, { value: current, label: current, hint: current }];
}

export function langHint(lang, languages) {
  if (listedLanguages(languages))
    return 'Its pages are at the root of the URLs, the other languages under /<language>/. Changing it moves every URL: add redirects if the site is live.';
  const folder = CONTENT_DIR.split('/').pop();
  if (!lang || lang === folder || lang.split('-')[0] === folder) return '';
  return `Uses ${CONTENT_DIR}/ until ${contentRoot()}/${lang}/ exists; the running ewcms dev then picks it up.`;
}
