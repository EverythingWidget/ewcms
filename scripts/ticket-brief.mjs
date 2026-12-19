import fs from 'node:fs';
import path from 'node:path';
import { fetchIssueWithComments, parseIssueNumber } from './ticket-status.mjs';

const usage = 'Usage: bun run ticket:brief <N> (e.g. 278 or #278)';
const workflowHeading = '## Ticket build workflow';
const agentsPath = path.join(import.meta.dir, '..', 'AGENTS.md');

export function extractWorkflowSection(markdown) {
  const lines = String(markdown).split(/\r?\n/);
  const start = lines.findIndex((line) => line.trim() === workflowHeading);
  if (start === -1) throw new Error('AGENTS.md has no "' + workflowHeading + '" section');
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => /^#{1,2} /.test(line));
  return [lines[start], ...(end === -1 ? rest : rest.slice(0, end))].join('\n').trim();
}

export function formatTicketBrief({ number, issue, comments = [], workflow }) {
  const commentLines = comments.length
    ? comments.flatMap((comment) => ['--- ' + (comment.user?.login ?? '?') + ' ' + comment.created_at, (comment.body ?? '').trim(), ''])
    : ['(no comments)'];
  return [
    '# #' + number + ' ' + issue.title + ' [' + issue.state + ']',
    (issue.body ?? '').trim() || '(no body)',
    '## Comments (' + comments.length + ')\n' + commentLines.join('\n').trimEnd(),
    workflow,
  ].join('\n\n') + '\n';
}

export function runTicketBrief(argv, { fetchIssue = fetchIssueWithComments, readAgents = () => fs.readFileSync(agentsPath, 'utf8') } = {}) {
  let number;
  try {
    number = parseIssueNumber(argv[0]);
  } catch {
    throw new Error(usage);
  }
  const { issue, comments } = fetchIssue(number);
  return formatTicketBrief({ number, issue, comments, workflow: extractWorkflowSection(readAgents()) });
}

if (import.meta.main) {
  try {
    process.stdout.write(runTicketBrief(process.argv.slice(2)));
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
