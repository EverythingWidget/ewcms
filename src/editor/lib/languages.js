import { CONTENT_DIR, contentRoot } from '../../render/files.js';

export const LANGUAGES = [
  ['en', 'English'],
  ['nl', 'Nederlands'],
  ['de', 'Deutsch'],
  ['fr', 'Français'],
  ['es', 'Español'],
  ['it', 'Italiano'],
];

/** site.json `languages` when it lists more than one: lang is then the default of those. */
export const listedLanguages = (languages) =>
  Array.isArray(languages) && languages.length > 1 ? languages.map(String) : null;

/** The Language field's label: "Default language" when site.json lists more than one. */
export const languageLabel = (languages) =>
  listedLanguages(languages) ? 'Default language' : 'Language';

/**
 * The Language field's choices: every known language (and the site's own lang); only the listed
 * ones when site.json `languages` lists more than one.
 */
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
