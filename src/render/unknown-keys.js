/**
 * The unknown-key check, a leaf module (it imports only is.js) so text.js, the widgets and the
 * check files can all use it: check-helpers.js imports the widget registry, which imports them.
 */
import { isObject } from './is.js';

/**
 * Keys an object has that "known" doesn't list: "<key>" is not a <what> (<known>): remove it,
 * or rename it to one of those (theme.json, routes.json, pages, sections, widgets, social links,
 * site.json, header.json, text runs and lines, form fields, hero images).
 */
export function unknownKeyProblems(obj, known, what) {
  if (!isObject(obj)) return [];
  const list = [...new Set(known)].join(', ');
  return Object.keys(obj)
    .filter((k) => !known.includes(k))
    .map((k) => {
      const near = nearestKey(k, known);
      const fix = near
        ? 'did you mean "' + near + '"? Otherwise remove it'
        : 'remove it, or rename it to one of those';
      return '"' + k + '" is not a ' + what + ' (' + list + '): ' + fix;
    });
}

/** Edit distance between two short words (insert, delete, change one letter each cost 1). */
function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

/** The known key `key` is most likely a typo of (one or two letters off, any case), or undefined. */
export function nearestKey(key, known) {
  const k = key.toLowerCase();
  let best;
  let bestAt = 3;
  for (const name of known) {
    const d = distance(k, String(name).toLowerCase());
    if (d < bestAt && d < Math.max(2, Math.min(k.length, name.length) - 1))
      [best, bestAt] = [name, d];
  }
  return best;
}
