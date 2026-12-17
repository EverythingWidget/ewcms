function languageOf(pathname, langs) {
  const [fallback, ...others] = langs;
  const first = String(pathname || '')
    .split('/')
    .filter(Boolean)[0];
  return first && others.includes(first) ? first : fallback || '';
}

export function crossesLanguage(fromPath, toPath, langs) {
  if (!Array.isArray(langs) || langs.length < 2) return false;
  return languageOf(fromPath, langs) !== languageOf(toPath, langs);
}
