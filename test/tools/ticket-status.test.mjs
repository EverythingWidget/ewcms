// covers: scripts/ticket-status.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseIssueNumber, findMatchingShots, listShots, formatTicketStatus, projectStatusFor } from '../../scripts/ticket-status.mjs';

const issue = { title: 'Tools: helper', state: 'open', labels: [{ name: 'tooling' }], body: 'Body text' };
const git = { branch: 'main', head: 'abc1234', originMain: 'abc1234', ahead: '0', behind: '0', status: '## main...origin/main\n' };

test('accepts 273 or #273 and rejects anything else', () => {
  assert.equal(parseIssueNumber('273'), 273);
  assert.equal(parseIssueNumber('#273'), 273);
  assert.throws(() => parseIssueNumber('abc'));
  assert.throws(() => parseIssueNumber(undefined));
});

test('matches shots by whole issue number only', () => {
  assert.deepEqual(findMatchingShots(['273-a.png', 'b-2730.png', 'x_273.png', '1273.png'], 273), ['273-a.png', 'x_273.png']);
});

test('lists shots from a folder and returns null when it is absent', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ewcms-273-'));
  fs.writeFileSync(path.join(dir, 'issue-273.png'), '');
  assert.deepEqual(listShots(dir, 273), [path.join(dir, 'issue-273.png')]);
  assert.equal(listShots(path.join(dir, 'missing'), 273), null);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('finds the project status for the issue', () => {
  const items = [{ content: { number: 12 }, status: 'Done' }, { content: { number: 273, repository: 'EverythingWidget/ewcms' }, status: 'Queued' }];
  assert.equal(projectStatusFor(items, 273), 'Queued');
  assert.equal(projectStatusFor(items, 999), null);
});

test('formats issue, comments, git, project and shots', () => {
  const report = formatTicketStatus({
    number: 273,
    issue,
    comments: [{ user: { login: 'eeliya' }, created_at: '2026-12-19T10:00:00Z', body: 'Looks good' }],
    git,
    project: 'Queued',
    shots: ['/shots/273.png'],
  });
  for (const part of ['Issue #273', 'Tools: helper', 'open', 'tooling', 'Body text', 'Looks good', 'eeliya', 'abc1234', 'ahead 0', 'Status: Queued', '/shots/273.png']) {
    assert.ok(report.includes(part), part);
  }
});

test('degrades gracefully without project item, shots folder or comments', () => {
  const report = formatTicketStatus({ number: 273, issue: { ...issue, labels: [] }, comments: [], git, project: null, shots: null });
  assert.ok(report.includes('(no comments)'));
  assert.ok(report.includes('(not on board or unavailable)'));
  assert.ok(report.includes('(shots folder not found)'));
  assert.ok(report.includes('Labels: (none)'));
});
