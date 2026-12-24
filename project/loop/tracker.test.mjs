import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { loopRepo } from './fixtures/loop-repo.mjs';

const BOTH = { trackers: { linear: { team: 'ABC' }, github: {} }, default: 'github' };

function withTracker(check) {
  const loop = loopRepo(BOTH);
  try {
    check(loop);
  } finally {
    loop.cleanup();
  }
}

test('whoami asks every enabled tracker and exits 3 when one has no credentials', () => {
  withTracker((loop) => {
    loop.routes({
      'auth status': { status: 1, stderr: 'The token in GH_TOKEN is invalid.' },
      'GET user': { body: { login: 'me' } },
      'GET repos/{owner}/{repo}': { body: { full_name: 'example/app' } },
    });
    const result = loop.run('tracker.mjs', ['whoami']);
    assert.equal(result.status, 3);
    assert.equal(result.json.trackers.github.me, 'me');
    assert.equal(result.json.trackers.github.repo, 'example/app');
    assert.equal(result.json.trackers.linear.status, 3);
  });
});

test('create refuses a tracker the project does not enable', () => {
  withTracker((loop) => {
    const result = loop.run('tracker.mjs', ['create', '--tracker', 'jira', '--title', 't']);
    assert.equal(result.status, 1);
    assert.match(result.json.error, /--tracker must be one of linear, github/);
  });
});

test('a blocker from the other tracker is refused before anything is written', () => {
  withTracker((loop) => {
    const result = loop.run('tracker.mjs', ['update', '#5', '--blocked-by', 'ABC-1']);
    assert.equal(result.status, 1);
    assert.match(result.json.error, /same tracker/);
    assert.deepEqual(loop.ghCalls(), []);
  });
});

test('whoami exits 3 with the reason when the GitHub API refuses the login', () => {
  withTracker((loop) => {
    loop.routes({ 'GET user': { status: 1, stderr: 'gh: Bad credentials (HTTP 401)' } });
    const result = loop.run('tracker.mjs', ['whoami']);
    assert.equal(result.status, 3);
    assert.match(result.json.trackers.github.error, /not signed in.*Bad credentials/);
  });
});

function rankIssue(id, title) {
  const github = id.startsWith('#');
  if (github) {
    return {
      id: Number(id.slice(1)),
      number: Number(id.slice(1)),
      title,
      body: '',
      state: 'open',
      labels: [{ name: 'agent-ready' }],
      assignee: null,
      comments: 0,
      issue_dependencies_summary: { total_blocked_by: 0 },
      sub_issues_summary: { total: 0 },
      html_url: `https://github.com/example/app/issues/${id.slice(1)}`,
    };
  }
  return {
    id: `id-${id}`,
    identifier: id,
    title,
    priority: 0,
    startedAt: null,
    branchName: id.toLowerCase(),
    state: { name: 'Todo' },
    labels: { nodes: [{ name: 'agent-ready' }] },
    assignee: null,
    children: { nodes: [] },
    inverseRelations: { nodes: [] },
  };
}

test('a single-tracker project prints that tracker\'s JSON for issue', () => {
  const loop = loopRepo({ tracker: 'github' });
  try {
    loop.routes({
      'GET repos/{owner}/{repo}/issues/5': {
        body: {
          number: 5,
          title: 'A ticket',
          body: 'text',
          state: 'open',
          labels: [],
          assignee: null,
          comments: 0,
          issue_dependencies_summary: { total_blocked_by: 0 },
          sub_issues_summary: { total: 0 },
        },
      },
      'GET repos/{owner}/{repo}/issues/5/parent': { status: 1, stderr: 'gh: Not Found (HTTP 404)' },
    });
    const result = loop.run('tracker.mjs', ['issue', '#5']);
    assert.equal(result.status, 0, result.stdout);
    assert.equal(result.json.id, '#5');
    assert.equal(result.json.title, 'A ticket');
    assert.equal(result.json.trackers, undefined);
  } finally {
    loop.cleanup();
  }
});

test('queue merges ready issues from every enabled tracker', () => {
  withTracker((loop) => {
    loop.linear([
      { match: 'viewer { name }', data: { viewer: { name: 'linear-me' } } },
      {
        match: 'assignee: { null: true }',
        data: { issues: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [rankIssue('ABC-1', 'Linear ticket')] } },
      },
    ]);
    loop.routes({
      'GET user': { body: { login: 'gh-me' } },
      'GET repos/{owner}/{repo}/issues?state=open&assignee=none&labels=agent-ready&per_page=100': {
        body: [rankIssue('#7', 'GitHub ticket')],
      },
    });
    const fake = pathToFileURL(join(loop.repo, '.agents/loop/fixtures/fake-linear-fetch.mjs')).href;
    const result = loop.run('tracker.mjs', ['queue'], {
      env: { LINEAR_API_KEY: 'test-key', NODE_OPTIONS: `--import ${fake}` },
    });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    assert.equal(result.json.mode, 'workspace');
    assert.equal(result.json.me, 'gh-me');
    assert.deepEqual(
      result.json.issues.map((issue) => issue.id),
      ['ABC-1', '#7'],
    );
  });
});

test('queue reports the tracker that failed instead of merging a partial list', () => {
  withTracker((loop) => {
    loop.routes({
      'GET user': { status: 1, stderr: 'gh: Bad credentials (HTTP 401)' },
    });
    const result = loop.run('tracker.mjs', ['queue']);
    assert.notEqual(result.status, 0);
    assert.equal(result.json.ok, false);
  });
});

test('an adapter that prints no JSON is reported as that tracker\'s error', () => {
  const loop = loopRepo({ tracker: 'github' });
  try {
    writeFileSync(join(loop.repo, '.agents/loop/github.mjs'), 'process.stdout.write("not json"); process.exit(1);\n');
    const result = loop.run('tracker.mjs', ['whoami']);
    assert.equal(result.status, 1);
    assert.equal(result.json.ok, false);
    assert.match(result.json.error, /not json/);
  } finally {
    loop.cleanup();
  }
});

test('an unknown tracker command is refused before any adapter runs', () => {
  withTracker((loop) => {
    const result = loop.run('tracker.mjs', ['dance']);
    assert.equal(result.status, 1);
    assert.match(result.json.error, /Unknown command: dance/);
    assert.deepEqual(loop.ghCalls(), []);
  });
});
