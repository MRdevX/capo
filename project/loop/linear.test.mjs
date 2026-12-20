import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { loopRepo } from './fixtures/loop-repo.mjs';

const TEAM = { id: 'team-1', key: 'ABC', states: { nodes: [{ id: 'st-todo', name: 'Todo' }, { id: 'st-prog', name: 'In Progress' }] } };
const ISSUE_REF = { issue: { id: 'issue-1', identifier: 'ABC-1', description: 'old text', team: { id: 'team-1' }, inverseRelations: { nodes: [] } } };
const TEAM_CONTEXT = { team: TEAM, issueLabels: { nodes: [{ id: 'label-1', name: 'agent-ready', team: null }] } };

function withLinear(responses, check) {
  const loop = loopRepo({ tracker: 'linear', team: 'ABC' });
  try {
    loop.linear(responses);
    check(loop);
  } finally {
    loop.cleanup();
  }
}

const mutations = (loop) => loop.linearCalls().filter((call) => call.query.trim().startsWith('mutation'));

test('whoami without LINEAR_API_KEY exits 3 and says where the key goes', () => {
  withLinear([], (loop) => {
    const result = loop.linearRun(['whoami'], {});
    assert.equal(result.status, 3);
    assert.match(result.json.error, /LINEAR_API_KEY/);
  });
});

test('issue maps the GraphQL issue to the tracker JSON', () => {
  const issue = {
    identifier: 'ABC-1',
    title: 'A ticket',
    description: 'text',
    priority: 2,
    branchName: 'abc-1-a-ticket',
    url: 'https://linear.app/x/issue/ABC-1',
    state: { name: 'Todo' },
    labels: { nodes: [{ name: 'agent-ready' }] },
    assignee: null,
    project: { name: 'P' },
    team: { key: 'ABC' },
    parent: null,
    children: { nodes: [] },
    relations: { nodes: [] },
    inverseRelations: { nodes: [{ type: 'blocks', issue: { identifier: 'ABC-9' } }] },
    comments: { nodes: [{ body: 'later', createdAt: '2026-02-01', user: { name: 'b' } }, { body: 'first', createdAt: '2026-01-01', user: { name: 'a' } }] },
  };
  withLinear([{ match: 'identifier title description', data: { issue } }], (loop) => {
    const result = loop.linearRun(['issue', 'ABC-1']);
    assert.equal(result.status, 0, result.stdout);
    assert.equal(result.json.status, 'Todo');
    assert.deepEqual(result.json.blockedBy, ['ABC-9']);
    assert.equal(result.json.latestComment.body, 'later');
  });
});

test('update --state sends the state id of the team', () => {
  withLinear(
    [
      { match: 'issueUpdate', data: { issueUpdate: { success: true } } },
      { match: 'issueLabels', data: TEAM_CONTEXT },
      { match: 'inverseRelations(first: 50)', data: ISSUE_REF },
    ],
    (loop) => {
      const result = loop.linearRun(['update', 'ABC-1', '--state', 'In Progress']);
      assert.equal(result.status, 0, result.stdout);
      assert.deepEqual(mutations(loop)[0].variables, { id: 'issue-1', input: { stateId: 'st-prog' } });
    },
  );
});

test('update refuses --description-file together with --patch-file', () => {
  withLinear([], (loop) => {
    writeFileSync(join(loop.root, 'd.md'), 'x');
    const result = loop.linearRun(['update', 'ABC-1', '--description-file', join(loop.root, 'd.md'), '--patch-file', join(loop.root, 'd.md')]);
    assert.equal(result.status, 1);
    assert.match(result.json.error, /not both/);
  });
});

test('an unknown blocker fails before the issue is changed', () => {
  withLinear(
    [
      { match: 'issueUpdate', data: { issueUpdate: { success: true } } },
      { match: 'issueLabels', data: TEAM_CONTEXT },
      { match: 'inverseRelations(first: 50)', data: { issue: null } },
    ],
    (loop) => {
      const result = loop.linearRun(['update', 'ABC-1', '--state', 'In Progress', '--blocked-by', 'ABC-404']);
      assert.equal(result.status, 1);
      assert.deepEqual(mutations(loop), []);
    },
  );
});

test('the key is read from an `export LINEAR_API_KEY=...` line in the root .env', () => {
  withLinear([{ match: 'viewer', data: { viewer: { name: 'me' }, organization: { urlKey: 'ws' } } }], (loop) => {
    writeFileSync(join(loop.repo, '.env'), 'export LINEAR_API_KEY=from-dotenv\n');
    const result = loop.linearRun(['whoami'], {});
    assert.equal(result.status, 0, result.stdout);
    assert.equal(result.json.user, 'me');
  });
});
