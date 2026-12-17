export const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

export const hasValue = (v) =>
  typeof v === 'string' ? v.trim() !== '' : Array.isArray(v) && v.length > 0;

export const isExternal = (url = '') => /^https?:\/\//.test(url);

export const unsafeImageValue = (v) => /["'\s<]/.test(v);

export const isThemeColor = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
