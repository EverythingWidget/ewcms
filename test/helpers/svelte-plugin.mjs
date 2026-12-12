// Bun plugin for the tests (preloaded by bunfig.toml): the two things Vite does in the app that a
// plain runtime does not.
//   *.svelte.js    compiled by Svelte, so the editor's runes modules ($state, $derived, $effect) run
//   x.scss?raw     a stylesheet imported as its source text
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { plugin } from 'bun';
import { compileModule } from 'svelte/compiler';

plugin({
  name: 'ewcms-test-loaders',
  setup(build) {
    build.onLoad({ filter: /\.svelte\.js$/, namespace: 'file' }, ({ path }) => {
      if (path.includes('/node_modules/')) return undefined;
      const { js } = compileModule(readFileSync(path, 'utf8'), {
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
