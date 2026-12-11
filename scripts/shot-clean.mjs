/**
 * End of a mockup job: remove the Chrome profile that this job's shots shared (its own folder,
 * by the folder it runs in or EWCMS_SHOT_JOB; other jobs' profiles stay)
 * (bun run mock / bun run editor:shot --keep-profile), and one-off shot roots left by shots that
 * were killed. See scripts/shot.mjs "Chrome profiles".
 *
 *   bun run shot:clean
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { jobRoot, ONCE_PREFIX, pidAlive } from './shot.mjs';
import { stopKeptChrome } from '../test/helpers/browser-server.mjs';

const removed = [];
const job = jobRoot();
await stopKeptChrome(path.join(job, 'chrome'));
if (fs.existsSync(job)) {
  fs.rmSync(job, { recursive: true, force: true, maxRetries: 5 });
  removed.push(job);
}
for (const name of fs.readdirSync(os.tmpdir())) {
  if (!name.startsWith(ONCE_PREFIX)) continue;
  const pid = Number(name.slice(ONCE_PREFIX.length).split('-')[0]);
  if (!pid || !pidAlive(pid)) {
    const dir = path.join(os.tmpdir(), name);
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
    removed.push(dir);
  }
}
console.log(removed.length ? `removed:\n${removed.join('\n')}` : 'nothing to clean');
