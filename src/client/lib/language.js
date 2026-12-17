/**
 * Which language a path is in, and whether a link leaves it (#164).
 * `langs` is the site's languages, the default language first (empty on a one-language site).
 * A non-default code as the first part (`/en/about/` is `en`); anything else is the default language.
 *
 * A link that crosses languages is a full page load: the header, the footer and `<html lang>`
 * are that language's, so the router (src/client/router.js) does not swap the view.
 */

function languageOf(pathname, langs) {
  const [fallback, ...others] = langs;
  const first = String(pathname || '').split('/').filter(Boolean)[0];
  return first && others.includes(first) ? first : fallback || '';
}

/** True when `fromPath` and `toPath` are different languages. One language, or no list: never. */
export function crossesLanguage(fromPath, toPath, langs) {
  if (!Array.isArray(langs) || langs.length < 2) return false;
  return languageOf(fromPath, langs) !== languageOf(toPath, langs);
}
