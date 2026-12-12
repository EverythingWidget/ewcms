import { existsSync } from 'node:fs';
// #109: the one place that picks the browser for tests and shots. CHROME if set (an override
// only), else Playwright's bundled Chromium, which `bun install` downloads (postinstall), so
// every machine runs the same browser.
import { chromium } from 'playwright';

export function browserPath() {
  return process.env.CHROME || chromium.executablePath();
}

/** Throws, naming the path, when the browser file is missing. */
export function checkBrowser(exe = browserPath()) {
  if (!existsSync(exe)) throw new Error(`browser not found: ${exe}`);
  return exe;
}
