import { contentFromFiles } from '../../render/content/files.js';

export const previewContent = (files, { manifest = {}, images = {}, downloads = {} } = {}) => ({
  ...contentFromFiles(files),
  media: manifest,
  images,
  files: downloads,
});
