import { json, post } from './http.js';

export function createLocalDataLayer() {
  return {
    async load(lang) {
      let dev;
      try {
        dev = await json(lang ? `/__editor/content?lang=${encodeURIComponent(lang)}` : '/__editor/content');
      } catch (err) {
        if (err.error) throw err;
        throw new Error(`The editor only works with the dev server (bun run dev). ${err.message}`, {
          cause: err,
        });
      }
      return { ...dev, mode: 'dev', from: 'local files' };
    },
    save: (files, lang) => post('/__editor/save', { files, lang }),
    languages: (body) => post('/__editor/languages', body),
    status: () => json('/__editor/status'),
    publish: (message) => post('/__editor/publish', { message }),
  };
}
