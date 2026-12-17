// bun test --parallel loads this module once per file, and Bun runs no process exit
// handlers, so afterAll removes only this file's folders.
import { afterAll } from 'bun:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const made = [];

// A killed run never reaches afterAll. Drop this prefix's folders older than a day;
// a live run is never that old.
const DAY_MS = 24 * 60 * 60 * 1000;
const swept = new Set();
function sweepOld(prefix) {
  if (swept.has(prefix)) return;
  swept.add(prefix);
  const tmp = os.tmpdir();
  for (const name of fs.readdirSync(tmp)) {
    if (!name.startsWith(prefix)) continue;
    const dir = path.join(tmp, name);
    try {
      const st = fs.lstatSync(dir);
      if (st.isDirectory() && Date.now() - st.mtimeMs > DAY_MS)
        fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // removed meanwhile by another test file
    }
  }
}

afterAll(() => {
  for (const dir of made.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

export function tempDir(prefix) {
  sweepOld(prefix);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  made.push(dir);
  return dir;
}
