/**
 * Tiny value checks shared by the site, the editor and the client. A leaf module: it imports
 * nothing, so any module can use it (helpers.js imports schemas.js, which can't import it).
 */

/** A plain object: not null, not an array. */
export const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Has a setting a value to show: a text, or segments (an item's property)? */
export const hasValue = (v) =>
  typeof v === 'string' ? v.trim() !== '' : Array.isArray(v) && v.length > 0;

/** An absolute http(s) URL (a link or image off the site). */
export const isExternal = (url = '') => /^https?:\/\//.test(url);

/** Is an image value (a path or URL) unsafe to write into <img src/srcset>? It has a quote, a space or <. */
export const unsafeImageValue = (v) => /["'\s<]/.test(v);
