// covers: scripts/ticket-brief.mjs scripts/ticket-status.mjs AGENTS.md
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { extractWorkflowSection, runTicketBrief } from '../../scripts/ticket-brief.mjs';

const agents = '# Notes\r\n\r\n## Other\r\nx\r\n\r\n## Ticket build workflow\r\n\r\n- Step one\r\n- Step two\r\n\r\n## After\r\ny\r\n';
const issue = { title: 'Do it', state: 'open', body: 'Body text' };
const comments = [{ user: { login: 'eeliya' }, created_at: '2026-12-19', body: 'Clarified' }];

test('missing or invalid issue number fails with usage', () => {
  for (const argv of [[], ['abc'], ['-3']]) {
    assert.throws(() => runTicketBrief(argv, { fetchIssue: () => assert.fail('fetched'), readAgents: () => agents }), /Usage: bun run ticket:brief/);
  }
});

test('brief combines issue, comments and the CRLF AGENTS.md workflow section', () => {
  const brief = runTicketBrief(['#42'], {
    fetchIssue: (number) => {
      assert.equal(number, 42);
      return { issue, comments };
    },
    readAgents: () => agents,
  });
  assert.match(brief, /#42 Do it \[open\]/);
  assert.match(brief, /Body text/);
  assert.match(brief, /eeliya 2026-12-19\nClarified/);
  assert.match(brief, /## Ticket build workflow\n\n- Step one\n- Step two\n$/);
  assert.ok(!brief.includes('\r'));
});

test('repo AGENTS.md has the ticket build workflow section', () => {
  assert.match(extractWorkflowSection(fs.readFileSync(new URL('../../AGENTS.md', import.meta.url), 'utf8')), /ticket:land/);
});
