import { parseIssueNumber, git, gitOrThrow } from './ticket-git.mjs';
import { checkChanged } from './check-changed.mjs';

const usage = 'Usage: bun run ticket:land <N> "<subject>"';

function landAuthor(cwd) {
  const name = process.env.GIT_AUTHOR_NAME || git(cwd, ['config', 'user.name']).stdout;
  const email = process.env.GIT_AUTHOR_EMAIL || git(cwd, ['config', 'user.email']).stdout;
  if (!name || !email) throw new Error('Set git config user.name and user.email, or GIT_AUTHOR_NAME and GIT_AUTHOR_EMAIL.');
  return name + ' <' + email + '>';
}

export function ticketLand({ cwd = process.cwd(), number, subject, log = () => {}, runCheck = checkChanged }) {
  const issue = parseIssueNumber(number, usage);
  const title = String(subject ?? '').trim();
  if (!title) throw new Error(usage);
  const branch = gitOrThrow(cwd, ['rev-parse', '--abbrev-ref', 'HEAD']);
  if (branch === 'main') throw new Error('Refusing to land from main; run ticket:start first.');
  if (git(cwd, ['diff', '--cached', '--quiet']).ok) throw new Error('Nothing is staged; git add the files to land first.');
  const check = runCheck({ cwd, staged: true, log });
  if (!check.ok) throw new Error('check:changed failed (' + check.failed + '); nothing was committed (branch ' + branch + ' and staged files kept).');
  const step = (args) => {
    log('git ' + args.join(' '));
    const result = git(cwd, args);
    if (!result.ok) throw new Error('git ' + args.join(' ') + ' failed; nothing was forced or discarded (branch ' + branch + ' kept).\n' + (result.stderr || result.stdout));
    return result.stdout;
  };
  step(['commit', '--author=' + landAuthor(cwd), '-m', title, '-m', 'Closes #' + issue]);
  step(['checkout', 'main']);
  step(['pull', '--ff-only']);
  step(['merge', '--ff-only', branch]);
  step(['push', 'origin', 'main']);
  step(['branch', '-d', branch]);
  return step(['rev-parse', '--short', 'HEAD']);
}

if (import.meta.main) {
  try {
    const [number, ...subject] = process.argv.slice(2);
    const sha = ticketLand({ number, subject: subject.join(' '), log: (line) => console.log(line) });
    console.log('Landed ' + sha);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
