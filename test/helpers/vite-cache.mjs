// A Vite dev server keeps its pre-bundled dependencies in cacheDir, and by default that is
// node_modules/.vite of the checkout: every test server on a fixture site shares it, and
// servers that start together re-optimize over each other (a page then waits for a module that
// is gone). A test that starts a dev server on a folder inside the checkout gives it its own:
// createServer({ ...siteConfig({ root }), cacheDir: ownViteCache() }).
import { tempDir } from './temp-dir.mjs';

/** A new empty cache folder for one dev server, removed when the test file is done. */
export const ownViteCache = () => tempDir('ewcms-vite-cache-');
