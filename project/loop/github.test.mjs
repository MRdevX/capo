import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { loopRepo } from './fixtures/loop-repo.mjs';

const loop = dirname(fileURLToPath(import.meta.url));

const FAKE_GH = `#!/usr/bin/env node
const { readFileSync, writeFileSync, appendFileSync } = require('node:fs');
const store = process.env.FAKE_GH_STORE;
const issues = JSON.parse(readFileSync(store, 'utf8'));
const args = process.argv.slice(2);
const method = args.includes('-X') ? args[args.indexOf('-X') + 1] : 'GET';
const path = args.find((a, i) => i > 0 && a.startsWith('repos/'));
const body = args.includes('--input') ? JSON.parse(readFileSync(0, 'utf8')) : undefined;
appendFileSync(process.env.FAKE_GH_LOG, JSON.stringify({ method, path, body }) + '\\n');
const page = /issues\\/\\d+\\/comments\\?per_page=1&page=(\\d+)$/.exec(path ?? '')?.[1];
if (page) { process.stdout.write(JSON.stringify([{ body: 'comment ' + page, user: { login: 'someone' }, created_at: 'then' }])); process.exit(0); }
if (/\\/parent$/.test(path ?? '')) { process.stderr.write('gh: Not Found (HTTP 404)'); process.exit(1); }
const n = /issues\\/(\\d+)$/.exec(path ?? '')?.[1];
if (!n || !issues[n]) { process.stderr.write('fake gh: unsupported ' + args.join(' ')); process.exit(1); }
const issue = issues[n];
if (method === 'PATCH') {
  if (body.state) issue.state = body.state;
  if (body.state_reason) issue.state_reason = body.state_reason;
  if (body.labels) issue.labels = body.labels.map((name) => ({ name }));
  writeFileSync(store, JSON.stringify(issues));
}
process.stdout.write(JSON.stringify(issue));
`;

function setup(issue) {
  const root = mkdtempSync(join(tmpdir(), 'github-adapter-'));
  const repo = join(root, 'repo');
  execFileSync('git', ['init', '--quiet', '-b', 'main', repo]);
  execFileSync('git', ['remote', 'add', 'origin', 'git@github.com:example/app.git'], { cwd: repo });
  mkdirSync(join(repo, '.agents'), { recursive: true });
  cpSync(loop, join(repo, '.agents', 'loop'), { recursive: true });
  mkdirSync(join(repo, 'docs', 'agent'), { recursive: true });
  writeFileSync(join(repo, 'docs', 'agent', 'ticket-loop.json'), JSON.stringify({ tracker: 'github' }));
  const bin = join(root, 'bin');
  mkdirSync(bin);
  writeFileSync(join(bin, 'gh'), FAKE_GH);
  chmodSync(join(bin, 'gh'), 0o755);
  const store = join(root, 'issues.json');
  writeFileSync(store, JSON.stringify({ [issue.number]: issue }));
  const log = join(root, 'gh.log');
  writeFileSync(log, '');
  const run = (...args) =>
    JSON.parse(
      execFileSync('node', ['.agents/loop/github.mjs', ...args], {
        cwd: repo,
        encoding: 'utf8',
        env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, FAKE_GH_STORE: store, FAKE_GH_LOG: log },
      }),
    );
  const patches = () =>
    readFileSync(log, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line))
      .filter((call) => call.method === 'PATCH')
      .map((call) => call.body);
  const paths = () =>
    readFileSync(log, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line).path);
  return { root, run, patches, paths };
}

const issueFixture = (overrides) => ({
  number: 5,
  title: 'A ticket',
  body: '',
  state: 'open',
  state_reason: null,
  labels: [{ name: 'in-progress' }, { name: 'agent-ready' }],
  assignee: null,
  ...overrides,
});

test('moving a closed issue to In Review leaves it closed and only changes the labels asked for', () => {
  const { root, run, patches } = setup(issueFixture({ state: 'closed', state_reason: 'completed' }));
  try {
    const result = run('update', '#5', '--state', 'In Review', '--remove-label', 'agent-ready');
    assert.equal(result.status, 'Done');
    assert.match(result.note, /left closed/);
    const [patch] = patches();
    assert.equal(patch.state, undefined);
    assert.deepEqual(patch.labels, ['in-progress']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('moving an open issue to In Review swaps its state label', () => {
  const { root, run, patches } = setup(issueFixture());
  try {
    const result = run('update', '#5', '--state', 'In Review');
    assert.equal(result.status, 'In Review');
    assert.equal(result.note, undefined);
    const [patch] = patches();
    assert.equal(patch.state, 'open');
    assert.deepEqual(patch.labels, ['agent-ready', 'in-review']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('moving an open issue to Done closes it as completed', () => {
  const { root, run, patches } = setup(issueFixture());
  try {
    assert.equal(run('update', '#5', '--state', 'Done').status, 'Done');
    const [patch] = patches();
    assert.equal(patch.state, 'closed');
    assert.equal(patch.state_reason, 'completed');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('an issue whose counts say no blockers and no comments costs no blocked_by or comments request', () => {
  const counts = { comments: 0, issue_dependencies_summary: { total_blocked_by: 0 }, sub_issues_summary: { total: 0 } };
  const { root, run, paths } = setup(issueFixture(counts));
  try {
    const result = run('issue', '#5');
    assert.deepEqual(result.blockedBy, []);
    assert.equal(result.latestComment, null);
    assert.deepEqual(paths().filter((path) => /blocked_by|comments/.test(path ?? '')), []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('the latest comment is read as the last page of one comment', () => {
  const counts = { comments: 3, issue_dependencies_summary: { total_blocked_by: 0 } };
  const { root, run, paths } = setup(issueFixture(counts));
  try {
    assert.equal(run('issue', '#5').latestComment.body, 'comment 3');
    assert.ok(paths().includes('repos/{owner}/{repo}/issues/5/comments?per_page=1&page=3'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('update refuses --description-file together with --patch-file before any request', () => {
  const { root, run, paths } = setup(issueFixture());
  try {
    writeFileSync(join(root, 'd.md'), 'x');
    assert.throws(() => run('update', '#5', '--description-file', join(root, 'd.md'), '--patch-file', join(root, 'd.md')), (error) => {
      assert.match(JSON.parse(error.stdout).error, /not both/);
      return true;
    });
    assert.deepEqual(paths(), []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('an unknown blocker fails before the issue is patched', () => {
  const { root, run, patches } = setup(issueFixture());
  try {
    assert.throws(() => run('update', '#5', '--state', 'In Review', '--blocked-by', '#404'), (error) => {
      assert.equal(JSON.parse(error.stdout).ok, false);
      return true;
    });
    assert.deepEqual(patches(), []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

const REPO = 'repos/{owner}/{repo}';

function ghIssue(overrides = {}) {
  return {
    id: 50,
    number: 5,
    title: 'A ticket',
    body: '',
    state: 'open',
    state_reason: null,
    labels: [{ name: 'agent-ready' }],
    assignee: null,
    comments: 0,
    issue_dependencies_summary: { total_blocked_by: 0 },
    sub_issues_summary: { total: 0 },
    updated_at: 'then',
    html_url: 'https://github.com/example/app/issues/5',
    ...overrides,
  };
}

function withGithub(routes, check) {
  const repo = loopRepo({ tracker: 'github' });
  try {
    repo.routes(routes);
    check(repo);
  } finally {
    repo.cleanup();
  }
}

test('whoami prints the gh login and the repository name', () => {
  withGithub(
    {
      'GET user': { body: { login: 'me' } },
      [`GET ${REPO}`]: { body: { full_name: 'example/app' } },
    },
    (loop) => {
      const result = loop.run('github.mjs', ['whoami']);
      assert.equal(result.status, 0, result.stdout);
      assert.deepEqual(result.json, { ok: true, me: 'me', repo: 'example/app' });
    },
  );
});

test('graph walks sub-issues and marks a blocked ticket parked by the loop', () => {
  const child = ghIssue({
    number: 2,
    title: 'Child ticket',
    labels: [{ name: 'blocked' }],
    comments: 1,
    sub_issues_summary: { total: 1 },
  });
  const grandchild = ghIssue({ number: 3, title: 'Grandchild', labels: [] });
  withGithub(
    {
      'GET user': { body: { login: 'me' } },
      [`GET ${REPO}/issues/1/sub_issues?per_page=100`]: { body: [child] },
      [`GET ${REPO}/issues/2/sub_issues?per_page=100`]: { body: [grandchild] },
      [`GET ${REPO}/issues/2/comments?per_page=1&page=1`]: {
        body: [{ body: 'Parked by the ticket loop: wait', user: { login: 'me' }, created_at: 'then' }],
      },
    },
    (loop) => {
      const result = loop.run('github.mjs', ['graph', '#1', '--order', '#3,#2']);
      assert.equal(result.status, 0, result.stdout);
      assert.equal(result.json.mode, 'project');
      assert.deepEqual(result.json.order, ['#3', '#2']);
      assert.deepEqual(
        result.json.issues.map((issue) => issue.id),
        ['#2', '#3'],
      );
      assert.equal(result.json.issues[0].hasChildren, true);
      assert.equal(result.json.issues[0].status, 'Blocked');
      assert.equal(result.json.issues[0].lastCommentByLoop, true);
      assert.equal(result.json.issues[1].branch, 'feature/3-grandchild');
    },
  );
});

test('queue keeps unassigned ready issues in Todo and drops pull requests', () => {
  withGithub(
    {
      'GET user': { body: { login: 'me' } },
      [`GET ${REPO}/issues?state=open&assignee=none&labels=agent-ready&per_page=100`]: {
        body: [
          ghIssue({ number: 7, title: 'Ready', labels: [{ name: 'agent-ready' }] }),
          ghIssue({ number: 8, title: 'A PR', pull_request: { url: 'x' } }),
          ghIssue({ number: 9, title: 'Started', labels: [{ name: 'in-progress' }, { name: 'agent-ready' }], assignee: { login: 'me' } }),
        ],
      },
    },
    (loop) => {
      const result = loop.run('github.mjs', ['queue']);
      assert.equal(result.status, 0, result.stdout);
      assert.equal(result.json.mode, 'workspace');
      assert.deepEqual(
        result.json.issues.map((issue) => issue.id),
        ['#7'],
      );
    },
  );
});

test('issue reports the parent, children, blockers and the latest listed comment', () => {
  withGithub(
    {
      [`GET ${REPO}/issues/5`]: {
        body: ghIssue({ comments: undefined, sub_issues_summary: { total: 1 }, issue_dependencies_summary: { total_blocked_by: 1 } }),
      },
      [`GET ${REPO}/issues/5/parent`]: { body: { number: 1 } },
      [`GET ${REPO}/issues/5/sub_issues?per_page=100`]: { body: [{ number: 6, title: 'Child' }] },
      [`GET ${REPO}/issues/5/dependencies/blocked_by?per_page=100`]: { body: [{ number: 4 }] },
      [`GET ${REPO}/issues/5/comments?per_page=100`]: {
        body: [
          { body: 'first', user: { login: 'a' }, created_at: 't1' },
          { body: 'later', user: { login: 'b' }, created_at: 't2' },
        ],
      },
    },
    (loop) => {
      const result = loop.run('github.mjs', ['issue', '#5']);
      assert.equal(result.status, 0, result.stdout);
      assert.equal(result.json.parent, '#1');
      assert.deepEqual(result.json.children, [{ id: '#6', title: 'Child' }]);
      assert.deepEqual(result.json.blockedBy, ['#4']);
      assert.equal(result.json.latestComment.body, 'later');
    },
  );
});

test('a parent lookup that is not a 404 is an error', () => {
  withGithub(
    {
      [`GET ${REPO}/issues/5`]: { body: ghIssue() },
      [`GET ${REPO}/issues/5/parent`]: { status: 1, stderr: 'gh: boom (HTTP 500)' },
    },
    (loop) => {
      const result = loop.run('github.mjs', ['issue', '#5']);
      assert.equal(result.status, 1);
      assert.match(result.json.error, /HTTP 500/);
    },
  );
});

test('update assigns me, adds a new blocker, and skips a blocker already listed', () => {
  const current = ghIssue({ issue_dependencies_summary: { total_blocked_by: 1 } });
  withGithub(
    {
      'GET user': { body: { login: 'me' } },
      [`GET ${REPO}/issues/5`]: { body: current },
      [`GET ${REPO}/issues/4`]: { body: ghIssue({ id: 40, number: 4, title: 'Blocker' }) },
      [`GET ${REPO}/issues/5/dependencies/blocked_by?per_page=100`]: { body: [{ number: 3 }] },
      [`PATCH ${REPO}/issues/5`]: { body: current },
      [`POST ${REPO}/issues/5/dependencies/blocked_by`]: { body: { ok: true } },
    },
    (loop) => {
      const result = loop.run('github.mjs', ['update', '#5', '--assignee', 'me', '--blocked-by', '#4']);
      assert.equal(result.status, 0, result.stdout);
      const calls = loop.ghCalls();
      assert.deepEqual(calls.find((call) => call.method === 'PATCH').body.assignees, ['me']);
      assert.deepEqual(calls.find((call) => call.method === 'POST').body, { issue_id: 40 });
    },
  );
});

test('update does not add a blocker the issue already lists', () => {
  const current = ghIssue({ issue_dependencies_summary: { total_blocked_by: 1 } });
  withGithub(
    {
      [`GET ${REPO}/issues/5`]: { body: current },
      [`GET ${REPO}/issues/4`]: { body: ghIssue({ id: 40, number: 4, title: 'Blocker' }) },
      [`GET ${REPO}/issues/5/dependencies/blocked_by?per_page=100`]: { body: [{ number: 4 }] },
      [`PATCH ${REPO}/issues/5`]: { body: current },
    },
    (loop) => {
      const result = loop.run('github.mjs', ['update', '#5', '--blocked-by', '#4']);
      assert.equal(result.status, 0, result.stdout);
      assert.ok(!loop.ghCalls().some((call) => call.method === 'POST'));
    },
  );
});

test('update --assignee none clears assignees, and an unknown state is refused', () => {
  withGithub(
    {
      [`GET ${REPO}/issues/5`]: { body: ghIssue() },
      [`PATCH ${REPO}/issues/5`]: { body: ghIssue() },
    },
    (loop) => {
      const cleared = loop.run('github.mjs', ['update', '#5', '--assignee', 'none']);
      assert.equal(cleared.status, 0, cleared.stdout);
      assert.deepEqual(loop.ghCalls().find((call) => call.method === 'PATCH').body.assignees, []);
      const unknown = loop.run('github.mjs', ['update', '#5', '--state', 'Nope']);
      assert.equal(unknown.status, 1);
      assert.match(unknown.json.error, /Unknown state "Nope"/);
    },
  );
});

test('comment posts the body file and create files a child with a blocker', () => {
  withGithub(
    {
      [`POST ${REPO}/issues/5/comments`]: { body: { html_url: 'https://github.com/example/app/issues/5#c' } },
      [`GET ${REPO}/issues/1`]: { body: ghIssue({ id: 10, number: 1, title: 'Epic' }) },
      [`GET ${REPO}/issues/4`]: { body: ghIssue({ id: 40, number: 4, title: 'Blocker' }) },
      [`POST ${REPO}/issues`]: { body: ghIssue({ id: 80, number: 8, title: 'New ticket', html_url: 'https://github.com/example/app/issues/8' }) },
      [`POST ${REPO}/issues/1/sub_issues`]: { body: { ok: true } },
      [`POST ${REPO}/issues/8/dependencies/blocked_by`]: { body: { ok: true } },
    },
    (loop) => {
      writeFileSync(join(loop.root, 'c.md'), 'hello');
      writeFileSync(join(loop.root, 'd.md'), 'created body');
      const comment = loop.run('github.mjs', ['comment', '#5', '--body-file', join(loop.root, 'c.md')]);
      assert.equal(comment.status, 0, comment.stdout);
      assert.equal(comment.json.url, 'https://github.com/example/app/issues/5#c');
      const created = loop.run('github.mjs', [
        'create',
        '--title',
        'New ticket',
        '--description-file',
        join(loop.root, 'd.md'),
        '--parent',
        '#1',
        '--blocked-by',
        '#4',
        '--label',
        'agent-ready',
      ]);
      assert.equal(created.status, 0, created.stdout);
      assert.equal(created.json.id, '#8');
      assert.equal(created.json.branch, 'feature/8-new-ticket');
      const posted = loop.ghCalls().find((call) => call.method === 'POST' && call.path === `${REPO}/issues`);
      assert.deepEqual(posted.body.labels, ['agent-ready', 'backlog']);
      assert.equal(posted.body.body, 'created body');
    },
  );
});

test('comment and create refuse missing arguments, and an unknown command prints usage', () => {
  withGithub({}, (loop) => {
    const comment = loop.run('github.mjs', ['comment', '#5']);
    assert.equal(comment.status, 1);
    assert.match(comment.json.error, /comment needs a body file/);
    const created = loop.run('github.mjs', ['create', '--title', 'T']);
    assert.equal(created.status, 1);
    assert.match(created.json.error, /create needs --title and --description-file/);
    const usage = loop.run('github.mjs', ['nope']);
    assert.equal(usage.status, 1);
    assert.match(usage.json.error, /Usage: github.mjs/);
    const badId = loop.run('github.mjs', ['issue', 'ABC-1']);
    assert.equal(badId.status, 1);
    assert.match(badId.json.error, /Not a GitHub issue id/);
  });
});

test('github.mjs says when the gh CLI is missing', () => {
  withGithub({}, (loop) => {
    const result = loop.run('github.mjs', ['whoami'], { env: { PATH: join(loop.root, 'no-gh') } });
    assert.equal(result.status, 3);
    assert.match(result.json.error, /gh CLI is not installed|not signed in/);
  });
});

test('unparseable gh JSON fails the command', () => {
  withGithub({ [`GET ${REPO}/issues/5`]: { body: 'not-json' } }, (loop) => {
    const result = loop.run('github.mjs', ['issue', '#5']);
    assert.equal(result.status, 1);
    assert.match(result.json.error, /unparseable JSON/);
  });
});
