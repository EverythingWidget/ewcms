import { existsSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
// #109: the one place that picks the browser for tests and shots. CHROME if set (an override
// only), else Playwright's bundled Chromium, which `bun install` downloads (postinstall), so
// every machine runs the same browser.
import { chromium } from 'playwright';

const repo = path.resolve(fileURLToPath(import.meta.url), '../..');
/** The command that downloads the browser, also named in the error when that fails. */
export const INSTALL_COMMAND = 'bunx playwright install chromium';

export function browserPath() {
  return process.env.CHROME || chromium.executablePath();
}

/** Throws, naming the path, when the browser file is missing. */
export function checkBrowser(exe = browserPath()) {
  if (!existsSync(exe)) throw new Error(`browser not found: ${exe}`);
  return exe;
}

/** Playwright's CLI, found the way `import 'playwright'` finds the package (#119): the lookup
 * walks up the folders, because Playwright can be installed in a folder above the repo. */
export function playwrightCli() {
  const require = createRequire(import.meta.url);
  return path.join(path.dirname(require.resolve('playwright/package.json')), 'cli.js');
}

/** Runs `playwright install chromium` with this Playwright's own CLI. Throws when it fails. */
function installChromium() {
  const cli = playwrightCli();
  const r = spawnSync(process.execPath, [cli, 'install', 'chromium'], {
    cwd: repo,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  if (r.error) throw r.error;
  if (r.status !== 0) {
    const out = `${r.stdout ?? ''}\n${r.stderr ?? ''}`.trim();
    throw new Error(out ? `exit ${r.status}: ${out.split('\n').slice(-5).join(' ')}` : `exit ${r.status}`);
  }
}

/**
 * The browser's path, downloading Playwright's Chromium once first when it is missing (#118):
 * `bun install` skips postinstall when it thinks nothing changed, so the browser can be gone.
 * CHROME is an override: when it is set, nothing is ever downloaded.
 */
export async function ensureBrowser({ install = installChromium } = {}) {
  if (process.env.CHROME) return process.env.CHROME;
  const exe = chromium.executablePath();
  if (existsSync(exe)) return exe;
  try {
    await install();
  } catch (e) {
    throw new Error(
      `could not download the browser (${exe}): ${e?.message ?? e}. Run: ${INSTALL_COMMAND}`,
      { cause: e },
    );
  }
  if (!existsSync(exe))
    throw new Error(
      `could not download the browser (${exe}): it is still missing after the download. Run: ${INSTALL_COMMAND}`,
    );
  return exe;
}
