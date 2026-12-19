import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const repoSlug = 'EverythingWidget/ewcms';
const defaultShotsDir = '/workspace/ewcms-shots';

export function parseIssueNumber(value) {
  const match = /^#?(\d+)$/.exec(String(value ?? '').trim());
  if (!match) throw new Error('Usage: bun run ticket:status <N> (e.g. 273 or #273)');
  return Number(match[1]);
}

export function findMatchingShots(fileNames, number) {
  const pattern = new RegExp('(^|[^0-9])' + number + '([^0-9]|$)');
  return fileNames.filter((name) => pattern.test(name)).sort();
}

export function listShots(dir, number) {
  try {
    return findMatchingShots(fs.readdirSync(dir), number).map((name) => path.join(dir, name));
  } catch {
    return null;
  }
}

function section(title, lines) {
  return ['== ' + title + ' ==', ...lines].join('\n');
}

export function formatTicketStatus({ number, issue, comments = [], git, project, shots }) {
  const labels = (issue.labels ?? []).map((label) => (typeof label === 'string' ? label : label.name));
  const issueLines = [
    'Title: ' + issue.title,
    'State: ' + issue.state,
    'Labels: ' + (labels.length ? labels.join(', ') : '(none)'),
    '',
    (issue.body ?? '').trim() || '(no body)',
  ];
  const commentLines = comments.length
    ? comments.flatMap((comment) => ['--- ' + (comment.user?.login ?? '?') + ' ' + comment.created_at, (comment.body ?? '').trim(), ''])
    : ['(no comments)'];
  const gitLines = git
    ? [
        'Branch: ' + git.branch,
        'HEAD ' + git.head + ' vs origin/main ' + git.originMain + ' (ahead ' + git.ahead + ', behind ' + git.behind + ')',
        git.status.trimEnd(),
      ]
    : ['(unavailable)'];
  const projectLines = [project ? 'Status: ' + project : '(not on board or unavailable)'];
  const shotLines = shots === null || shots === undefined ? ['(shots folder not found)'] : shots.length ? shots : ['(none)'];
  return [
    section('Issue #' + number, issueLines),
    section('Comments (' + comments.length + ')', commentLines),
    section('Git', gitLines),
    section('Project board', projectLines),
    section('Screenshots', shotLines),
  ].join('\n\n') + '\n';
}

export function projectStatusFor(items, number) {
  const item = (items ?? []).find((entry) => entry.content?.number === number && (entry.content?.repository ?? repoSlug).endsWith('ewcms'));
  return item?.status ?? null;
}

function run(command, args) {
  const result = spawnSync(command, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (result.status !== 0) throw new Error((result.stderr || result.error?.message || command + ' failed').trim());
  return result.stdout;
}

function tryRun(command, args) {
  try {
    return run(command, args);
  } catch {
    return null;
  }
}

function readGitState() {
  const branch = tryRun('git', ['rev-parse', '--abbrev-ref', 'HEAD']);
  if (branch === null) return null;
  const head = tryRun('git', ['rev-parse', '--short', 'HEAD'])?.trim() ?? '?';
  const originMain = tryRun('git', ['rev-parse', '--short', 'origin/main'])?.trim() ?? '?';
  const [behind = '?', ahead = '?'] = (tryRun('git', ['rev-list', '--left-right', '--count', 'origin/main...HEAD']) ?? '').trim().split(/\s+/);
  return { branch: branch.trim(), head, originMain, ahead, behind, status: tryRun('git', ['status', '-sb']) ?? '' };
}

function readProjectStatus(number) {
  const output = tryRun('gh', ['project', 'item-list', '1', '--owner', 'EverythingWidget', '--format', 'json', '--limit', '1000']);
  if (!output) return null;
  try {
    return projectStatusFor(JSON.parse(output).items, number);
  } catch {
    return null;
  }
}

export function fetchIssueWithComments(number) {
  const issue = JSON.parse(run('gh', ['api', 'repos/' + repoSlug + '/issues/' + number]));
  const comments = JSON.parse(run('gh', ['api', '--paginate', '--slurp', 'repos/' + repoSlug + '/issues/' + number + '/comments'])).flat();
  return { issue, comments };
}

export function main(argv = process.argv.slice(2)) {
  const number = parseIssueNumber(argv[0]);
  const { issue, comments } = fetchIssueWithComments(number);
  const report = formatTicketStatus({
    number,
    issue,
    comments,
    git: readGitState(),
    project: readProjectStatus(number),
    shots: listShots(process.env.EWCMS_SHOTS_DIR || defaultShotsDir, number),
  });
  process.stdout.write(report);
}

if (import.meta.main) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
