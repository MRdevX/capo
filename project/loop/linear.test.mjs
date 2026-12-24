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

const TEAM_FULL = {
  id: 'team-1',
  key: 'ABC',
  states: {
    nodes: [
      { id: 'st-backlog', name: 'Backlog' },
      { id: 'st-todo', name: 'Todo' },
      { id: 'st-prog', name: 'In Progress' },
      { id: 'st-blocked', name: 'Blocked' },
    ],
  },
};
const TEAM_CONTEXT_FULL = {
  team: TEAM_FULL,
  issueLabels: { nodes: [{ id: 'label-1', name: 'agent-ready', team: null }] },
};

function rankNode(overrides = {}) {
  return {
    id: 'id-1',
    identifier: 'ABC-1',
    title: 'A ticket',
    priority: 2,
    startedAt: null,
    branchName: 'abc-1-a-ticket',
    state: { name: 'Todo' },
    labels: { nodes: [{ name: 'agent-ready' }] },
    assignee: null,
    children: { nodes: [] },
    inverseRelations: { nodes: [] },
    ...overrides,
  };
}

function page(nodes, { next = false, cursor = null } = {}) {
  return { pageInfo: { hasNextPage: next, endCursor: cursor }, nodes };
}

function issueRef(identifier, overrides = {}) {
  return {
    issue: {
      id: `id-${identifier}`,
      identifier,
      description: 'old text',
      team: { id: 'team-1' },
      inverseRelations: { nodes: [] },
      ...overrides,
    },
  };
}

test('graph of a project pages every issue and keeps the given order', () => {
  withLinear(
    [
      { match: 'viewer { name }', data: { viewer: { name: 'me' } } },
      { match: 'projects(filter:', data: { projects: { nodes: [{ id: 'proj-1', name: 'Roadmap' }] } } },
      {
        match: 'project(id:',
        after: null,
        data: { project: { issues: page([rankNode()], { next: true, cursor: 'c1' }) } },
      },
      {
        match: 'project(id:',
        after: 'c1',
        data: {
          project: {
            issues: page([
              rankNode({
                id: 'id-2',
                identifier: 'ABC-2',
                title: 'Second',
                children: { nodes: [{ id: 'child' }] },
                inverseRelations: { nodes: [{ type: 'blocks', issue: { identifier: 'ABC-9' } }] },
              }),
            ]),
          },
        },
      },
    ],
    (loop) => {
      const result = loop.linearRun(['graph', 'Roadmap', '--order', 'ABC-2, ABC-1']);
      assert.equal(result.status, 0, result.stdout);
      assert.equal(result.json.mode, 'project');
      assert.equal(result.json.me, 'me');
      assert.deepEqual(result.json.order, ['ABC-2', 'ABC-1']);
      assert.deepEqual(
        result.json.issues.map((issue) => issue.id),
        ['ABC-1', 'ABC-2'],
      );
      assert.equal(result.json.issues[1].hasChildren, true);
      assert.deepEqual(result.json.issues[1].blockedBy, ['ABC-9']);
    },
  );
});

test('graph of an epic walks every descendant, including a blocked ticket parked by the loop', () => {
  withLinear(
    [
      { match: 'viewer { name }', data: { viewer: { name: 'me' } } },
      {
        match: 'children(first:',
        id: 'ABC-10',
        data: {
          issue: {
            children: page([
              rankNode({
                id: 'id-11',
                identifier: 'ABC-11',
                title: 'Child',
                children: { nodes: [{ id: 'id-12' }] },
              }),
            ]),
          },
        },
      },
      {
        match: 'children(first:',
        id: 'ABC-11',
        data: {
          issue: {
            children: page([
              rankNode({
                id: 'id-12',
                identifier: 'ABC-12',
                title: 'Grandchild',
                state: { name: 'Blocked' },
              }),
            ]),
          },
        },
      },
      {
        match: 'nodes { body createdAt }',
        id: 'ABC-12',
        data: { issue: { comments: { nodes: [{ body: 'Parked by the ticket loop: wait', createdAt: '2026-02-01' }] } } },
      },
    ],
    (loop) => {
      const result = loop.linearRun(['graph', 'ABC-10']);
      assert.equal(result.status, 0, result.stdout);
      assert.deepEqual(
        result.json.issues.map((issue) => issue.id),
        ['ABC-11', 'ABC-12'],
      );
      assert.equal(result.json.issues[0].hasChildren, true);
      assert.equal(result.json.issues[1].lastCommentByLoop, true);
    },
  );
});

test('queue pages unassigned ready tickets in Todo', () => {
  withLinear(
    [
      { match: 'viewer { name }', data: { viewer: { name: 'me' } } },
      {
        match: 'assignee: { null: true }',
        after: null,
        data: { issues: page([rankNode()], { next: true, cursor: 'q1' }) },
      },
      {
        match: 'assignee: { null: true }',
        after: 'q1',
        data: { issues: page([rankNode({ id: 'id-2', identifier: 'ABC-2', title: 'Second', assignee: { name: 'me' } })]) },
      },
    ],
    (loop) => {
      const result = loop.linearRun(['queue']);
      assert.equal(result.status, 0, result.stdout);
      assert.equal(result.json.mode, 'workspace');
      assert.deepEqual(
        result.json.issues.map((issue) => [issue.id, issue.assignee]),
        [
          ['ABC-1', null],
          ['ABC-2', 'me'],
        ],
      );
    },
  );
});

test('graph refuses a missing scope, an unknown project, and two projects with the same name', () => {
  withLinear([], (loop) => {
    const missing = loop.linearRun(['graph']);
    assert.equal(missing.status, 1);
    assert.match(missing.json.error, /graph needs a project or an epic/);
  });
  withLinear([{ match: 'projects(filter:', data: { projects: { nodes: [] } } }], (loop) => {
    const unknown = loop.linearRun(['graph', 'Missing']);
    assert.equal(unknown.status, 1);
    assert.match(unknown.json.error, /No Linear project named Missing/);
  });
  withLinear(
    [{ match: 'projects(filter:', data: { projects: { nodes: [{ id: 'a', name: 'Roadmap' }, { id: 'b', name: 'Roadmap' }] } } }],
    (loop) => {
      const extra = loop.linearRun(['graph', 'Roadmap']);
      assert.equal(extra.status, 1);
      assert.match(extra.json.error, /More than one project matches Roadmap/);
    },
  );
});

test('issue lists children, blocks, and related tickets', () => {
  const issue = {
    identifier: 'ABC-1',
    title: 'A ticket',
    description: 'text',
    priority: 2,
    branchName: 'abc-1-a-ticket',
    url: 'https://linear.app/x/issue/ABC-1',
    state: { name: 'Todo' },
    labels: { nodes: [{ name: 'agent-ready' }] },
    assignee: { name: 'me' },
    project: { name: 'P' },
    team: { key: 'ABC' },
    parent: { identifier: 'ABC-10', title: 'Epic' },
    children: { nodes: [{ identifier: 'ABC-2', title: 'Child', state: { name: 'Todo' } }] },
    relations: {
      nodes: [
        { type: 'blocks', relatedIssue: { identifier: 'ABC-3' } },
        { type: 'related', relatedIssue: { identifier: 'ABC-4' } },
      ],
    },
    inverseRelations: { nodes: [{ type: 'related', issue: { identifier: 'ABC-5' } }] },
    comments: { nodes: [] },
  };
  withLinear([{ match: 'identifier title description', data: { issue } }], (loop) => {
    const result = loop.linearRun(['issue', 'ABC-1']);
    assert.equal(result.status, 0, result.stdout);
    assert.deepEqual(result.json.children, [{ id: 'ABC-2', title: 'Child', status: 'Todo' }]);
    assert.deepEqual(result.json.blocks, ['ABC-3']);
    assert.deepEqual(result.json.related, ['ABC-4', 'ABC-5']);
    assert.equal(result.json.latestComment, null);
    assert.equal(result.json.assignee, 'me');
  });
});

test('update assigns, retitles, labels, writes a description, and adds a new blocker', () => {
  withLinear(
    [
      { match: 'issueUpdate', data: { issueUpdate: { success: true } } },
      { match: 'issueRelationCreate', data: { issueRelationCreate: { success: true } } },
      { match: 'issueLabels', data: TEAM_CONTEXT_FULL },
      { match: 'viewer { id }', data: { viewer: { id: 'user-1' } } },
      { match: 'inverseRelations(first: 50)', id: 'ABC-9', data: issueRef('ABC-9') },
      { match: 'inverseRelations(first: 50)', id: 'ABC-1', data: issueRef('ABC-1') },
    ],
    (loop) => {
      writeFileSync(join(loop.root, 'd.md'), 'new text');
      const result = loop.linearRun([
        'update',
        'ABC-1',
        '--assignee',
        'me',
        '--title',
        'Renamed',
        '--add-label',
        'agent-ready',
        '--description-file',
        join(loop.root, 'd.md'),
        '--blocked-by',
        'ABC-9',
      ]);
      assert.equal(result.status, 0, result.stdout);
      assert.deepEqual(result.json.blockersAdded, ['ABC-9']);
      const update = mutations(loop).find((call) => call.query.includes('issueUpdate'));
      assert.equal(update.variables.input.assigneeId, 'user-1');
      assert.equal(update.variables.input.title, 'Renamed');
      assert.deepEqual(update.variables.input.addedLabelIds, ['label-1']);
      assert.equal(update.variables.input.description, 'new text');
    },
  );
});

test('update --assignee none clears the assignee and skips a blocker already on the issue', () => {
  withLinear(
    [
      { match: 'issueUpdate', data: { issueUpdate: { success: true } } },
      { match: 'issueLabels', data: TEAM_CONTEXT_FULL },
      { match: 'inverseRelations(first: 50)', id: 'ABC-9', data: issueRef('ABC-9') },
      {
        match: 'inverseRelations(first: 50)',
        id: 'ABC-1',
        data: issueRef('ABC-1', { inverseRelations: { nodes: [{ type: 'blocks', issue: { identifier: 'ABC-9' } }] } }),
      },
    ],
    (loop) => {
      const result = loop.linearRun(['update', 'ABC-1', '--assignee', 'none', '--remove-label', 'agent-ready', '--blocked-by', 'ABC-9']);
      assert.equal(result.status, 0, result.stdout);
      assert.deepEqual(result.json.blockersAdded, []);
      assert.equal(mutations(loop).some((call) => call.query.includes('issueRelationCreate')), false);
      assert.equal(mutations(loop).find((call) => call.query.includes('issueUpdate')).variables.input.assigneeId, null);
    },
  );
});

test('update refuses an unknown state, an unknown label, and an assignee other than me or none', () => {
  withLinear(
    [
      { match: 'issueLabels', data: TEAM_CONTEXT_FULL },
      { match: 'inverseRelations(first: 50)', data: issueRef('ABC-1') },
    ],
    (loop) => {
      const state = loop.linearRun(['update', 'ABC-1', '--state', 'Nope']);
      assert.equal(state.status, 1);
      assert.match(state.json.error, /no state "Nope"/);
      const label = loop.linearRun(['update', 'ABC-1', '--add-label', 'missing']);
      assert.equal(label.status, 1);
      assert.match(label.json.error, /No label "missing"/);
    },
  );
  withLinear([], (loop) => {
    const assignee = loop.linearRun(['update', 'ABC-1', '--assignee', 'you']);
    assert.equal(assignee.status, 1);
    assert.match(assignee.json.error, /--assignee takes me or none/);
  });
});

test('comment posts the body file on the issue', () => {
  withLinear(
    [
      { match: 'commentCreate', data: { commentCreate: { success: true } } },
      { match: 'inverseRelations(first: 50)', data: issueRef('ABC-1') },
    ],
    (loop) => {
      writeFileSync(join(loop.root, 'c.md'), 'hello');
      const result = loop.linearRun(['comment', 'ABC-1', '--body-file', join(loop.root, 'c.md')]);
      assert.equal(result.status, 0, result.stdout);
      assert.equal(result.json.id, 'ABC-1');
      assert.equal(mutations(loop)[0].variables.input.body, 'hello');
    },
  );
});

test('comment and create refuse missing arguments, and create fails when the team key is missing', () => {
  withLinear([], (loop) => {
    const comment = loop.linearRun(['comment', 'ABC-1']);
    assert.equal(comment.status, 1);
    assert.match(comment.json.error, /comment needs an id and a body file/);
    const create = loop.linearRun(['create', '--title', 'T']);
    assert.equal(create.status, 1);
    assert.match(create.json.error, /create needs --project, --title and --description-file/);
    const usage = loop.linearRun(['nope']);
    assert.equal(usage.status, 1);
    assert.match(usage.json.error, /Usage: linear.mjs/);
    const issue = loop.linearRun(['issue']);
    assert.equal(issue.status, 1);
    assert.match(issue.json.error, /issue needs an id/);
    const update = loop.linearRun(['update']);
    assert.equal(update.status, 1);
    assert.match(update.json.error, /update needs an id/);
  });
  withLinear([{ match: 'teams(filter:', data: { teams: { nodes: [] } } }], (loop) => {
    writeFileSync(join(loop.root, 'd.md'), 'body');
    const result = loop.linearRun(['create', '--project', 'Roadmap', '--title', 'T', '--description-file', join(loop.root, 'd.md')]);
    assert.equal(result.status, 1);
    assert.match(result.json.error, /No team with key ABC/);
  });
});

test('create files the issue on the project, under a parent, with a blocker', () => {
  withLinear(
    [
      { match: 'issueCreate', data: { issueCreate: { issue: { id: 'id-20', identifier: 'ABC-20', branchName: 'abc-20', url: 'https://linear.app/x/ABC-20', inverseRelations: { nodes: [] } } } } },
      { match: 'issueRelationCreate', data: { issueRelationCreate: { success: true } } },
      { match: 'teams(filter:', data: { teams: { nodes: [{ id: 'team-1' }] } } },
      { match: 'issueLabels', data: TEAM_CONTEXT_FULL },
      { match: 'projects(filter:', data: { projects: { nodes: [{ id: 'proj-1', name: 'Roadmap' }] } } },
      { match: 'inverseRelations(first: 50)', id: 'ABC-10', data: issueRef('ABC-10') },
      { match: 'inverseRelations(first: 50)', id: 'ABC-9', data: issueRef('ABC-9') },
    ],
    (loop) => {
      writeFileSync(join(loop.root, 'd.md'), 'created body');
      const result = loop.linearRun([
        'create',
        '--project',
        'Roadmap',
        '--title',
        'New ticket',
        '--description-file',
        join(loop.root, 'd.md'),
        '--parent',
        'ABC-10',
        '--label',
        'agent-ready',
        '--blocked-by',
        'ABC-9',
      ]);
      assert.equal(result.status, 0, result.stdout);
      assert.equal(result.json.id, 'ABC-20');
      assert.deepEqual(result.json.blockersAdded, ['ABC-9']);
      const created = mutations(loop).find((call) => call.query.includes('issueCreate'));
      assert.equal(created.variables.input.projectId, 'proj-1');
      assert.equal(created.variables.input.parentId, 'id-ABC-10');
      assert.equal(created.variables.input.stateId, 'st-backlog');
      assert.deepEqual(created.variables.input.labelIds, ['label-1']);
      assert.equal(created.variables.input.description, 'created body');
    },
  );
});

test('comment refuses a missing body file, and update refuses a patch that cannot apply', () => {
  withLinear(
    [
      { match: 'issueLabels', data: TEAM_CONTEXT_FULL },
      { match: 'inverseRelations(first: 50)', data: issueRef('ABC-1') },
    ],
    (loop) => {
      const missing = loop.linearRun(['comment', 'ABC-1', '--body-file', join(loop.root, 'nope.md')]);
      assert.equal(missing.status, 1);
      assert.match(missing.json.error, /Cannot read/);
      writeFileSync(join(loop.root, 'bad.json'), '{');
      const broken = loop.linearRun(['update', 'ABC-1', '--patch-file', join(loop.root, 'bad.json')]);
      assert.equal(broken.status, 1);
      assert.match(broken.json.error, /bad\.json/);
      writeFileSync(join(loop.root, 'miss.json'), JSON.stringify([{ op: 'replace', old_string: 'absent', new_string: 'x' }]));
      const patch = loop.linearRun(['update', 'ABC-1', '--patch-file', join(loop.root, 'miss.json')]);
      assert.equal(patch.status, 1);
      assert.match(patch.json.error, /anchor not found/);
    },
  );
});

test('a Linear HTTP error is reported with the status and body', () => {
  withLinear([{ match: 'viewer', httpStatus: 503, text: 'down' }], (loop) => {
    const result = loop.linearRun(['whoami']);
    assert.equal(result.status, 1);
    assert.match(result.json.error, /Linear API 503: down/);
  });
});

test('a GraphQL error payload fails the command', () => {
  withLinear([{ match: 'viewer', errors: [{ message: 'nope' }] }], (loop) => {
    const result = loop.linearRun(['whoami']);
    assert.equal(result.status, 1);
    assert.match(result.json.error, /Linear API:.*nope/);
  });
});
