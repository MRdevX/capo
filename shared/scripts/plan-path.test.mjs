import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = join(dirname(fileURLToPath(import.meta.url)), 'plan-path.sh');
const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')));

function workspace(...repos) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'plan-path-')));
  for (const repo of repos) {
    mkdirSync(join(dir, repo));
    execFileSync('git', ['-C', join(dir, repo), 'init', '-q', '-b', 'main'], { env });
  }
  return dir;
}

function plan(folder, key = 'ABC-123') {
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, `${key}.md`), '# plan\n');
  return join(folder, `${key}.md`);
}

function planPath(cwd, args = ['ABC-123'], extra = {}) {
  const result = spawnSync('bash', [script, ...args], { cwd, env: { ...env, PLAN_ROOT: '', ...extra }, encoding: 'utf8' });
  return { status: result.status, out: result.stdout.trim(), err: result.stderr };
}

test('inside a repo the plan is in its docs/plans, which is created', () => {
  const ws = workspace('api');
  const { status, out, err } = planPath(join(ws, 'api'));
  assert.equal(status, 0);
  assert.equal(out, join(ws, 'api/docs/plans/ABC-123.md'));
  assert.equal(err, '');
  assert.ok(existsSync(join(ws, 'api/docs/plans')));
});

test('a worktree and a subfolder resolve to the main checkout', () => {
  const ws = workspace('api');
  const api = join(ws, 'api');
  const git = ['-C', api, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false'];
  execFileSync('git', [...git, 'commit', '-q', '--allow-empty', '-m', 'init'], { env });
  execFileSync('git', [...git, 'worktree', 'add', '-q', '.claude/worktrees/abc', '-b', 'abc'], { env });
  mkdirSync(join(api, 'src'));
  assert.equal(planPath(join(api, '.claude/worktrees/abc')).out, join(api, 'docs/plans/ABC-123.md'));
  assert.equal(planPath(join(api, 'src')).out, join(api, 'docs/plans/ABC-123.md'));
});

test('the dir argument stands in for the current folder', () => {
  const ws = workspace('api');
  assert.equal(planPath(tmpdir(), ['ABC-123', join(ws, 'api')]).out, join(ws, 'api/docs/plans/ABC-123.md'));
});

test('PLAN_ROOT wins inside a repo, in a workspace and anywhere else, and is created', () => {
  const ws = workspace('api');
  const root = join(ws, 'plans/tickets');
  const bare = realpathSync(mkdtempSync(join(tmpdir(), 'plan-path-bare-')));
  for (const cwd of [join(ws, 'api'), ws, bare]) {
    const { status, out, err } = planPath(cwd, ['ABC-123'], { PLAN_ROOT: root });
    assert.equal(status, 0);
    assert.equal(out, join(root, 'ABC-123.md'));
    assert.equal(err, '');
  }
  assert.ok(existsSync(root));
  assert.ok(!existsSync(join(ws, 'api/docs')));
});

test('a workspace folder that holds repos keeps the plan in its own docs/plans', () => {
  const ws = workspace('api', 'web');
  const { status, out } = planPath(ws);
  assert.equal(status, 0);
  assert.equal(out, join(ws, 'docs/plans/ABC-123.md'));
  assert.ok(existsSync(join(ws, 'docs/plans')));
});

test('a folder that is no repo and holds none fails with a message and prints no path', () => {
  const ws = workspace();
  mkdirSync(join(ws, 'notes'));
  const { status, out, err } = planPath(ws);
  assert.equal(status, 1);
  assert.equal(out, '');
  assert.match(err, /not in a git repo and holds none/);
  assert.ok(!existsSync(join(ws, 'docs')));
});

test('a plan in a sibling repo is reused from another repo and from the workspace folder', () => {
  const ws = workspace('api', 'web');
  const existing = plan(join(ws, 'api/docs/plans'));
  for (const cwd of [join(ws, 'web'), ws]) {
    const { status, out, err } = planPath(cwd);
    assert.equal(status, 0);
    assert.equal(out, existing);
    assert.match(err, /ABC-123 already has a plan/);
  }
  assert.ok(!existsSync(join(ws, 'web/docs')));
  assert.equal(planPath(join(ws, 'web'), ['ABC-124']).out, join(ws, 'web/docs/plans/ABC-124.md'));
});

test('a plan in the workspace folder is reused from inside a repo', () => {
  const ws = workspace('api', 'web');
  const existing = plan(join(ws, 'docs/plans'));
  const { out, err } = planPath(join(ws, 'web'));
  assert.equal(out, existing);
  assert.match(err, /already has a plan/);
});

test('with PLAN_ROOT set, a plan that already exists in a repo is reused, and one in PLAN_ROOT wins', () => {
  const ws = workspace('api', 'web');
  const root = join(ws, 'plans');
  const inRepo = plan(join(ws, 'api/docs/plans'));
  const reused = planPath(join(ws, 'web'), ['ABC-123'], { PLAN_ROOT: root });
  assert.equal(reused.out, inRepo);
  assert.match(reused.err, /already has a plan/);
  const inRoot = plan(root);
  const direct = planPath(join(ws, 'web'), ['ABC-123'], { PLAN_ROOT: root });
  assert.equal(direct.out, inRoot);
  assert.equal(direct.err, '');
});

test('the repo own plan wins over a sibling copy, without a note', () => {
  const ws = workspace('api', 'web');
  plan(join(ws, 'api/docs/plans'));
  const own = plan(join(ws, 'web/docs/plans'));
  const { out, err } = planPath(join(ws, 'web'));
  assert.equal(out, own);
  assert.equal(err, '');
});
