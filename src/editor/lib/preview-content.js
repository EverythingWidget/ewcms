import { contentFromFiles } from '../../render/files.js';

/**
 * The site's content as the preview renders it in the editor: the edited files, the generated
 * image sizes (media.json) and images.json, which are not edited files.
 */
export const previewContent = (files, { manifest = {}, images = {} } = {}) => ({
  ...contentFromFiles(files),
  media: manifest,
  images,
});
