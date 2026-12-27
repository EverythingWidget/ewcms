import path from 'node:path';
import { svelte, vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import staticSite, { engineSveltePlugin } from './vite-plugin-static-site.mjs';
import { mocksPlugin } from '../editor/sandbox/mock-api.mjs';
import { loadSiteConfig } from './site-config.mjs';
import fs from 'node:fs';
import { ENGINE, enginePath, posixPath } from './engine.mjs';

async function svelteDevtoolsPlugin() {
  try {
    const { svelteDevtools } = await import('@sveltejs/vite-devtools-svelte');
    return svelteDevtools();
  } catch {
    return false;
  }
}

function engineAliases() {
  const { exports } = JSON.parse(fs.readFileSync(enginePath('package.json'), 'utf8'));
  return Object.entries(exports)
    .filter(([, file]) => /\.m?js$/.test(file))
    .map(([key, file]) => ({
      find: new RegExp(`^${`ewcms${key.slice(1)}`.replace(/[/.]/g, '\\$&')}$`),
      replacement: posixPath(enginePath(file)),
    }));
}

export { staticSite, engineSveltePlugin, mocksPlugin };
export function siteConfig({ root = process.cwd(), devtools = true } = {}) {
  root = path.resolve(root);
  // the site's folders (ewcms.config.mjs): public files and the build
  const site = loadSiteConfig(root);
  const engine = posixPath(ENGINE);
  return {
    root,
    resolve: { alias: engineAliases() },
    // the site's .env.local (R2_* keys for the editor's uploads)
    envDir: root,
    plugins: [
      // the mock sandbox's list and deletes (dev only), before the site's pages
      mocksPlugin(),
      staticSite(),
      devtools ? svelteDevtoolsPlugin() : false,
      engineSveltePlugin(),
      // Svelte is editor-only (src/editor/svelte, and the editor's mock sandbox: src/editor/sandbox/). The public site never imports it.
      // vitePreprocess: components can use <style lang="scss">. Runes mode everywhere (also for a
      // component that uses none); test/editor/svelte.test.mjs compiles with the same options.
      svelte({
        include: [`${engine}/src/editor/**/*.svelte`],
        preprocess: vitePreprocess(),
        compilerOptions: { runes: true },
        // the engine's svelte.config.js, if any, not the site's working folder's
        configFile: false,
      }),
    ],
    publicDir: site.publicDir,
    css: { preprocessorOptions: { scss: { api: 'modern-compiler' } } },
    build: {
      outDir: site.outDir,
      emptyOutDir: true,
      target: 'es2020',
      assetsInlineLimit: 0,
      modulePreload: { polyfill: false },
      // Only the public site is built: index.html (the site's, else the engine's template:
      // src/cli/vite-plugin-static-site.mjs). The visual editor and the mock sandbox are dev only.
      rolldownOptions: {
        // "/" also on Windows: the static-site plugin serves it when the site has no index.html
        input: { main: posixPath(path.join(root, 'index.html')) },
      },
    },
    preview: { port: 4173, host: '127.0.0.1' },
  };
}

export default siteConfig;
