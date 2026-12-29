import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { plugin } from 'bun';
import { compileModuleCached } from './svelte-compile-cache.mjs';

plugin({
  name: 'ewcms-test-loaders',
  setup(build) {
    build.onLoad({ filter: /\.svelte\.js$/, namespace: 'file' }, ({ path }) => {
      if (path.includes('/node_modules/')) return undefined;
      const { js } = compileModuleCached(readFileSync(path, 'utf8'), {
        filename: path,
        generate: 'client',
      });
      return { contents: js.code, loader: 'js' };
    });
    build.onResolve({ filter: /\.scss\?raw$/ }, ({ path, importer }) => ({
      path: resolve(dirname(importer), path.replace(/\?raw$/, '')),
      namespace: 'scss-raw',
    }));
    build.onLoad({ filter: /.*/, namespace: 'scss-raw' }, ({ path }) => ({
      contents: `export default ${JSON.stringify(readFileSync(path, 'utf8'))};`,
      loader: 'js',
    }));
  },
});
