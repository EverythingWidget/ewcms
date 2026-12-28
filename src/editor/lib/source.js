import { media } from '../svelte/state/media.svelte.js';
import { json } from '../data/http.js';
import { ui } from '../svelte/state/ui.svelte.js';

const withLang = (body) => (body?.lang || !ui.lang ? body : { ...body, lang: ui.lang });

const session = crypto.randomUUID();

export function withDraft(path) {
  const url = new URL(path, location.origin);
  url.searchParams.set('draft', session);
  return url.pathname + url.search + url.hash;
}

export const draft = (files) =>
  json('/__editor/draft', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ files, session, lang: ui.lang || undefined }),
  });

export const sizes = (key) =>
  json('/__editor/media/sizes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ key }),
  });

export const pagesOp = (body) =>
  json('/__editor/pages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(withLang(body)),
  });

export const templatesOp = (body) =>
  json('/__editor/templates', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

export const sourcesOp = (body) =>
  json('/__editor/sources', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(withLang(body)),
  });

export const syncedOp = (body) =>
  json('/__editor/synced', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(withLang(body)),
  });

export async function mediaOp(body) {
  const res = await json('/__editor/media', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  media.images = res.images;
  media.manifest = res.media;
  return res;
}

export async function listDownloads() {
  const res = await json('/__editor/files');
  media.downloads = res.files || {};
  media.r2 = !!res.r2;
  return res;
}

export async function filesOp(body) {
  const res = await json('/__editor/files', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  media.downloads = res.files || media.downloads;
  return res;
}

export function uploadDownload(file, onprogress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/__editor/files/upload');
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
    xhr.setRequestHeader('X-Filename', encodeURIComponent(file.name));
    xhr.upload.onprogress = (e) => e.lengthComputable && onprogress?.(e.loaded / e.total);
    xhr.upload.onload = () => onprogress?.(1);
    xhr.onload = () => {
      let data = null;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        /* not JSON */
      }
      if (xhr.status === 200 && data?.name) {
        media.downloads = data.files || media.downloads;
        resolve(data);
      } else reject(new Error(data?.error || `Upload failed (${xhr.status})`));
    };
    xhr.onerror = () => reject(new Error('Upload failed: the dev server did not answer'));
    xhr.send(file);
  });
}

export function upload(file, onprogress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/__editor/upload');
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
    xhr.setRequestHeader('X-Filename', encodeURIComponent(file.name));
    xhr.upload.onprogress = (e) => e.lengthComputable && onprogress?.(e.loaded / e.total);
    xhr.upload.onload = () => onprogress?.(1);
    xhr.onload = () => {
      let data = null;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        /* not JSON */
      }
      if (xhr.status === 200 && data?.key) resolve(data);
      else reject(new Error(data?.error || `Upload failed (${xhr.status})`));
    };
    xhr.onerror = () => reject(new Error('Upload failed: the dev server did not answer'));
    xhr.send(file);
  });
}
