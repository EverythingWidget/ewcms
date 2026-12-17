import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const dir = import.meta.dirname;
const files = fs
  .readdirSync(dir, { recursive: true })
  .map((f) => String(f).split('\\').join('/'))
  .filter(
    (f) =>
      /\.test\.(m?js)$/.test(f) &&
      !f.startsWith('tools/') &&
      !f.startsWith('fixtures/') &&
      f !== 'browser-ports.test.mjs',
  )
  .map((f) => path.join(dir, f));

export function fixedPorts(src) {
  const found = [];
  for (const m of src.matchAll(/--port['"]?\s*,?\s*['"]?(\d{2,5})\b/g)) found.push(m[1]);
  for (const m of src.matchAll(/\bport:\s*(\d{2,5})\b/g)) found.push(m[1]);
  for (const m of src.matchAll(/\.listen\(\s*(\d{2,5})\b/g)) found.push(m[1]);
  for (const m of src.matchAll(/\b(?:const|let)\s+\w*PORT\w*\s*=\s*(\d{2,5})\b/g)) found.push(m[1]);
  return found;
}

test('the guard reads the test files', () => {
  assert.ok(files.length > 100, `only ${files.length} test files scanned`);
});

test('no test file starts a server on a fixed port', () => {
  const bad = files
    .map((f) => [path.relative(dir, f), fixedPorts(fs.readFileSync(f, 'utf8'))])
    .filter(([, ports]) => ports.length)
    .map(([f, ports]) => `${f}: ${ports.join(', ')}`);
  assert.deepEqual(bad, []);
});

test('a fixed port is recognised, a free port is not', () => {
  assert.deepEqual(
    fixedPorts(
      "spawn('bun', ['bin/ewcms.mjs', 'dev', '--port', String(PORT)])\nconst PORT = 5391;",
    ),
    ['5391'],
  );
  assert.deepEqual(fixedPorts('server.listen(8080)'), ['8080']);
  assert.deepEqual(fixedPorts('server: { port: 5199 }'), ['5199']);
  assert.deepEqual(
    fixedPorts("'--port', 'auto' port: 0 listen(0, '127.0.0.1') http://localhost:5173"),
    [],
  );
});
