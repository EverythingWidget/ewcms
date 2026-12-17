import { tempDir } from './temp-dir.mjs';

export const ownViteCache = () => tempDir('ewcms-vite-cache-');
