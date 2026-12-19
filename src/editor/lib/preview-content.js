import { contentFromFiles } from '../../render/content/files.js';

export const previewContent = (files, { manifest = {}, images = {} } = {}) => ({
  ...contentFromFiles(files),
  media: manifest,
  images,
});
