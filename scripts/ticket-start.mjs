import { parseIssueNumber, git, gitOrThrow } from './ticket-git.mjs';

const usage = 'Usage: bun run ticket:start <N> <slug> (e.g. 274 git-wrappers)';

export function sanitizeSlug(value) {
  const slug = String(value ?? '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (!slug) throw new Error(usage);
  return slug;
}

export function ticketStart({ cwd = process.cwd(), number, slug }) {
  const issue = parseIssueNumber(number, usage);
  const branch = 'ticket-' + issue + '-' + sanitizeSlug(slug);
  if (gitOrThrow(cwd, ['status', '--porcelain', '--untracked-files=no'])) {
    throw new Error('Tracked files have uncommitted changes; commit or stash them first.');
  }
  if (git(cwd, ['rev-parse', '--verify', '--quiet', 'refs/heads/' + branch]).ok) {
    throw new Error('Branch ' + branch + ' already exists.');
  }
  gitOrThrow(cwd, ['checkout', 'main']);
  gitOrThrow(cwd, ['pull', '--ff-only']);
  gitOrThrow(cwd, ['checkout', '-b', branch]);
  return branch;
}

if (import.meta.main) {
  try {
    const [number, slug] = process.argv.slice(2);
    console.log('On branch ' + ticketStart({ number, slug }));
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
