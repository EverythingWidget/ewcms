import { contentFromFiles } from '../../render/files.js';

export const previewContent = (files, { manifest = {}, images = {} } = {}) => ({
  ...contentFromFiles(files),
  media: manifest,
  images,
});
