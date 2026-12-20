import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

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
