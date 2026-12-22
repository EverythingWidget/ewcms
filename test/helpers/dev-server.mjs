import { createServer } from 'vite';
import { siteConfig } from '../../src/cli/vite.js';
import { SITE_B } from '../fixtures/index.mjs';
import { ownViteCache } from './vite-cache.mjs';

export async function devServer(kitPhotos) {
  const before = process.env.EWCMS_KIT_PHOTOS;
  if (kitPhotos) process.env.EWCMS_KIT_PHOTOS = '1';
  else delete process.env.EWCMS_KIT_PHOTOS;
  try {
    const server = await createServer({
      ...(await siteConfig({ root: SITE_B })),
      configFile: false,
      cacheDir: ownViteCache(),
      logLevel: 'error',
      server: { port: 0, host: '127.0.0.1' },
    });
    await server.listen();
    return server;
  } finally {
    if (before === undefined) delete process.env.EWCMS_KIT_PHOTOS;
    else process.env.EWCMS_KIT_PHOTOS = before;
  }
}

