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

afterAll(() => {
  for (const dir of made.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

/** A new empty temp folder, removed when this test file is done. */
export function tempDir(prefix) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  made.push(dir);
  return dir;
}
