import fs from 'node:fs';
import path from 'node:path';
import { CUSTOM_CSS } from '../render/content/files.js';
import { loadSiteConfig } from './site-config.mjs';
import { writeFileAtomic } from './content.mjs';

export function customCssPath(root) {
  const site = loadSiteConfig(root);
  const dir = path.resolve(site.root, site.config.themeDir);
  const file = path.resolve(dir, 'custom.css');
  const rel = path.relative(dir, file);
  if (rel.startsWith('..') || path.isAbsolute(rel) || rel.includes(`..${path.sep}`))
    throw new Error('Not writable: theme/custom.css');
  return file;
}

export function readCustomCss(root) {
  try {
    return fs.readFileSync(customCssPath(root), 'utf8');
  } catch {
    return '';
  }
}

export function writeCustomCss(root, text) {
  if (typeof text !== 'string') throw new Error('theme/custom.css must be text');
  const file = customCssPath(root);
  if (!text.trim()) {
    fs.rmSync(file, { force: true });
    return file;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  writeFileAtomic(file, text.endsWith('\n') ? text : `${text}\n`);
  return file;
}

export const isCustomCss = (file) => file === CUSTOM_CSS;
