import { warnProblem } from './warn.js';

const FILE_NAME = /^[A-Za-z0-9](?:[A-Za-z0-9._-]*[A-Za-z0-9])?$/;

export const isSafeFileName = (name) =>
  typeof name === 'string' &&
  name.length > 0 &&
  name.length <= 120 &&
  FILE_NAME.test(name) &&
  !name.includes('..');

export const fileExt = (name) => {
  const ext = /\.([A-Za-z0-9]+)$/.exec(String(name || ''))?.[1];
  return ext ? ext.toUpperCase() : 'FILE';
};

export const fileIcon = (name) => (fileExt(name) === 'PDF' ? 'file-pdf' : 'file');

function fileUrl(ctx, name, entry = ctx?.files?.[name]) {
  if (!isSafeFileName(name) || !entry) return '';
  if (entry.source === 'r2' || entry.r2) {
    const base = String(ctx?.site?.mediaUrl || '').replace(/\/+$/, '');
    return base ? `${base}/files/${name}` : `/files/${name}`;
  }
  return `/files/${name}`;
}

export function fileHref(ctx, name, where = 'a link') {
  if (!isSafeFileName(name)) {
    warnProblem(
      `${where} points at file "${name ?? ''}", which is not a file name: use a name inside files/, with no folders or ..`,
      'links',
    );
    return '#';
  }
  const entry = ctx?.files?.[name];
  if (!entry) {
    warnProblem(
      `${where} points at file "${name}", which isn't there: put it in files/ or upload it to R2, or remove the link`,
      'links',
    );
    return `/files/${name}`;
  }
  if ((entry.source === 'r2' || entry.r2) && !ctx?.site?.mediaUrl)
    warnProblem(
      `${where} points at file "${name}", which is in R2, but no Images address is set: set "mediaUrl" in site.json (Site settings › Images)`,
      'links',
    );
  return fileUrl(ctx, name, entry);
}
