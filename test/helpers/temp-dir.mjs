// The one way tests make a temp folder: tempDir(prefix) is fs.mkdtempSync in os.tmpdir(), and the
// folders a test file makes are removed when that file is done. Under `bun test --parallel` each
// test file gets its own copy of this module, so the afterAll below only removes that file's
// folders, never those of a file still running beside it. Bun runs no process 'exit' handlers,
// which is why this hooks afterAll.
import { afterAll } from 'bun:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const made = [];

// #142: a run that is killed never reaches afterAll, so its folders stay in os.tmpdir(). On the first
// tempDir(prefix) call of a file, folders with that prefix older than a day are removed, so killed
// runs can't pile up. A day is far longer than any test run, so a folder still in use is never removed.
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

/** A new empty temp folder, removed when this test file is done. */
export function tempDir(prefix) {
  sweepOld(prefix);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  made.push(dir);
  return dir;
}
