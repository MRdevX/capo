import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { loopRepo } from './fixtures/loop-repo.mjs';

const loop = dirname(fileURLToPath(import.meta.url));
const DEFAULT_EXEC_BUFFER = 1024 * 1024;

function git(cwd, ...args) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    maxBuffer: 8 * DEFAULT_EXEC_BUFFER,
  }).trim();
}

function commit(cwd, message) {
  git(cwd, 'commit', '--allow-empty', '--quiet', '-m', message);
}

function installLoop(repo, config) {
  mkdirSync(join(repo, '.agents'), { recursive: true });
  cpSync(loop, join(repo, '.agents', 'loop'), { recursive: true });
  mkdirSync(join(repo, 'docs', 'agent'), { recursive: true });
  writeFileSync(join(repo, 'docs', 'agent', 'ticket-loop.json'), JSON.stringify(config));
}

function emptyRepo() {
  const root = mkdtempSync(join(tmpdir(), 'agent-loop-'));
  const repo = join(root, 'repo');
  git(root, 'init', '--quiet', '-b', 'main', repo);
  return { root, repo };
}

function rank(repo, graph) {
  try {
    return JSON.parse(
      execFileSync('node', ['.agents/loop/agent-loop.mjs', 'rank'], {
        cwd: repo,
        input: JSON.stringify(graph),
        encoding: 'utf8',
      }),
    );
  } catch (error) {
    return JSON.parse(error.stdout);
  }
}

function repoWithLargeMainHistory() {
  const root = mkdtempSync(join(tmpdir(), 'agent-loop-'));
  const origin = join(root, 'origin.git');
  const repo = join(root, 'repo');
  git(root, 'init', '--quiet', '--bare', '-b', 'main', origin);
  git(root, 'clone', '--quiet', origin, repo);
  git(repo, 'config', 'user.email', 'test@example.test');
  git(repo, 'config', 'user.name', 'test');
  git(repo, 'checkout', '--quiet', '-b', 'main');

  const body = 'x'.repeat(64 * 1024);
  const commits = Math.ceil((2 * DEFAULT_EXEC_BUFFER) / body.length);
  for (let i = 0; i < commits; i++) commit(repo, `chore: filler ${i}\n\n${body}`);
  commit(repo, 'feat: already shipped (ABC-1)');
  git(repo, 'push', '--quiet', 'origin', 'main');

  git(repo, 'branch', 'epic-test');
  git(repo, 'checkout', '--quiet', 'epic-test');
  commit(repo, 'feat: first ticket (ABC-2)');
  commit(repo, 'feat: second ticket (ABC-3)');
  git(repo, 'checkout', '--quiet', 'main');

  installLoop(repo, { tracker: 'linear', team: 'ABC' });
  return { root, repo };
}

test('epic status survives a main history larger than the default exec buffer', () => {
  const { root, repo } = repoWithLargeMainHistory();
  try {
    assert.ok(
      git(repo, 'log', '--format=%B', 'origin/main').length > DEFAULT_EXEC_BUFFER,
      'fixture main log must exceed the default buffer',
    );
    const output = execFileSync('node', ['.agents/loop/agent-loop.mjs', 'epic', 'status', 'epic-test'], {
      cwd: repo,
      encoding: 'utf8',
    });
    assert.deepEqual(JSON.parse(output).merged.sort(), ['ABC-2', 'ABC-3']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('GitHub ids rank by the configured labels and states', () => {
  const { root, repo } = emptyRepo();
  try {
    installLoop(repo, { tracker: 'github' });
    const result = rank(repo, {
      mode: 'workspace',
      issues: [
        { id: '#7', title: 'ready', status: 'Todo', labels: ['agent-ready'], priority: 0 },
        { id: '#3', title: 'ready, older', status: 'Todo', labels: ['agent-ready'], priority: 0 },
        { id: '#9', title: 'unlabelled', status: 'Todo', labels: [] },
        { id: '#4', title: 'shipped', status: 'Done', labels: ['agent-ready'] },
      ],
    });
    assert.deepEqual(
      result.claimable.map((issue) => issue.id),
      ['#3', '#7'],
    );
    assert.deepEqual(result.waiting, [{ id: '#9', reason: 'Todo, not agent-ready' }]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a project with both trackers ranks Linear and GitHub ids together', () => {
  const { root, repo } = emptyRepo();
  try {
    installLoop(repo, { trackers: { linear: { team: 'ABC' }, github: {} }, default: 'github' });
    const result = rank(repo, {
      mode: 'workspace',
      issues: [
        { id: '#12', title: 'github', status: 'Todo', labels: ['agent-ready'], priority: 0 },
        { id: 'ABC-12', title: 'linear', status: 'Todo', labels: ['agent-ready'], priority: 0 },
        { id: 'ABC-5', title: 'linear, older', status: 'Todo', labels: ['agent-ready'], priority: 0 },
      ],
    });
    assert.deepEqual(
      result.claimable.map((issue) => issue.id),
      ['ABC-5', '#12', 'ABC-12'],
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('an epic story with subtasks is listed as an epic, and its subtasks are claimable', () => {
  const { root, repo } = emptyRepo();
  try {
    installLoop(repo, { tracker: 'github' });
    const result = rank(repo, {
      mode: 'project',
      issues: [
        { id: '#2', title: 'story', status: 'Todo', labels: [], hasChildren: true },
        { id: '#3', title: 'subtask', status: 'Todo', labels: [], blockedBy: [] },
        { id: '#4', title: 'subtask after #3', status: 'Todo', labels: [], blockedBy: ['#3'] },
      ],
    });
    assert.deepEqual(result.epics, ['#2']);
    assert.deepEqual(
      result.claimable.map((issue) => issue.id),
      ['#3'],
    );
    assert.deepEqual(
      result.waiting.map((issue) => issue.id),
      ['#4'],
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a project without ticket-loop.json fails with a pointer to the config', () => {
  const { root, repo } = emptyRepo();
  try {
    mkdirSync(join(repo, '.agents'), { recursive: true });
    cpSync(loop, join(repo, '.agents', 'loop'), { recursive: true });
    const result = rank(repo, { issues: [] });
    assert.equal(result.ok, false);
    assert.match(result.error, /docs\/agent\/ticket-loop\.json/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

function repoWithWorktrees() {
  const loop = loopRepo({ tracker: 'linear', team: 'ABC' }, { remote: '/nonexistent/origin.git' });
  const { repo } = loop;
  git(repo, 'config', 'user.email', 'test@example.test');
  git(repo, 'config', 'user.name', 'test');
  writeFileSync(join(repo, 'shared.txt'), 'base\n');
  git(repo, 'add', 'shared.txt');
  commit(repo, 'chore: base');
  const worktree = (name, branch, base = 'main') => {
    const path = join(repo, '.claude', 'worktrees', name);
    git(repo, 'worktree', 'add', '--quiet', '-b', branch, path, base);
    return path;
  };
  return { loop, repo, worktree };
}

test('worktree sweep keeps a ticket worktree with uncommitted work and removes the clean one', () => {
  const { loop, worktree } = repoWithWorktrees();
  try {
    writeFileSync(join(worktree('ABC-1', 'abc-1-dirty'), 'work.txt'), 'not committed');
    worktree('ABC-2', 'abc-2-clean');
    const result = loop.run('agent-loop.mjs', ['worktree', 'sweep']);
    assert.equal(result.status, 0, result.stdout);
    assert.deepEqual(result.json.kept, ['ABC-1']);
    assert.deepEqual(result.json.removed.map((entry) => entry.id), ['ABC-2']);
    assert.ok(existsSync(join(loop.repo, '.claude', 'worktrees', 'ABC-1', 'work.txt')));
  } finally {
    loop.cleanup();
  }
});

test('epic merge that git refuses fails as JSON and leaves the epic branch where it was', () => {
  const { loop, repo, worktree } = repoWithWorktrees();
  try {
    const epic = worktree('epic-epic-x', 'epic-x');
    const ticket = worktree('ABC-3', 'abc-3-change', 'epic-x');
    writeFileSync(join(ticket, 'shared.txt'), 'ticket\n');
    git(ticket, 'commit', '--quiet', '-am', 'feat: change');
    writeFileSync(join(epic, 'shared.txt'), 'local edit in the epic worktree\n');
    const before = git(repo, 'rev-parse', 'epic-x');
    const result = loop.run('agent-loop.mjs', ['epic', 'merge', 'ABC-3', 'feat: change', '--into', 'epic-x']);
    assert.equal(result.status, 1);
    assert.match(result.json.error, /failed and was aborted/);
    assert.equal(git(repo, 'rev-parse', 'epic-x'), before);
    assert.ok(existsSync(ticket));
  } finally {
    loop.cleanup();
  }
});

function repoWithOrigin(config = { tracker: 'linear', team: 'ABC' }) {
  const loop = loopRepo(config);
  const origin = join(loop.root, 'origin.git');
  git(loop.root, 'init', '--quiet', '--bare', '-b', 'main', origin);
  git(loop.repo, 'remote', 'set-url', 'origin', origin);
  git(loop.repo, 'config', 'user.email', 'test@example.test');
  git(loop.repo, 'config', 'user.name', 'test');
  writeFileSync(join(loop.repo, 'shared.txt'), 'base\n');
  git(loop.repo, 'add', 'shared.txt');
  commit(loop.repo, 'chore: base');
  git(loop.repo, 'push', '--quiet', '-u', 'origin', 'main');
  return { loop, repo: loop.repo, origin };
}

test('rank refuses stdin that is not JSON, and an unknown command prints usage', () => {
  const { loop } = repoWithWorktrees();
  try {
    const broken = loop.run('agent-loop.mjs', ['rank']);
    assert.equal(broken.status, 1);
    assert.match(broken.json.error, /could not parse the JSON/);
    const usage = loop.run('agent-loop.mjs', ['dance']);
    assert.equal(usage.status, 1);
    assert.match(usage.json.error, /Usage: agent-loop.mjs/);
    const epic = loop.run('agent-loop.mjs', ['epic']);
    assert.equal(epic.status, 1);
    assert.match(epic.json.error, /Usage: epic/);
    const worktree = loop.run('agent-loop.mjs', ['worktree']);
    assert.equal(worktree.status, 1);
    assert.match(worktree.json.error, /Usage: worktree/);
  } finally {
    loop.cleanup();
  }
});

test('worktree add creates a ticket checkout, refuses a second add, and remove reports a missing one', () => {
  const { loop, repo } = repoWithOrigin();
  try {
    const added = loop.run('agent-loop.mjs', ['worktree', 'add', 'ABC-8', 'abc-8-work']);
    assert.equal(added.status, 0, added.stdout);
    assert.equal(added.json.branch, 'abc-8-work');
    assert.equal(added.json.reused, false);
    assert.ok(existsSync(join(repo, '.claude', 'worktrees', 'ABC-8')));
    const again = loop.run('agent-loop.mjs', ['worktree', 'add', 'ABC-8', 'abc-8-work']);
    assert.equal(again.status, 1);
    assert.match(again.json.error, /already exists/);
    const missing = loop.run('agent-loop.mjs', ['worktree', 'remove', 'ABC-9']);
    assert.equal(missing.status, 0, missing.stdout);
    assert.equal(missing.json.removed, false);
    const removed = loop.run('agent-loop.mjs', ['worktree', 'remove', 'ABC-8']);
    assert.equal(removed.status, 0, removed.stdout);
    assert.equal(removed.json.removed, true);
    assert.equal(existsSync(join(repo, '.claude', 'worktrees', 'ABC-8')), false);
  } finally {
    loop.cleanup();
  }
});

test('epic open, merge, push and close land a ticket and drop the worktrees', () => {
  const { loop, repo } = repoWithOrigin();
  try {
    const opened = loop.run('agent-loop.mjs', ['epic', 'open', 'epic-x']);
    assert.equal(opened.status, 0, opened.stdout);
    assert.equal(opened.json.created, true);
    const added = loop.run('agent-loop.mjs', ['worktree', 'add', 'ABC-3', 'abc-3-change', '--base', 'epic-x']);
    assert.equal(added.status, 0, added.stdout);
    writeFileSync(join(repo, '.claude', 'worktrees', 'ABC-3', 'ticket.txt'), 'done\n');
    git(join(repo, '.claude', 'worktrees', 'ABC-3'), 'add', 'ticket.txt');
    git(join(repo, '.claude', 'worktrees', 'ABC-3'), 'commit', '--quiet', '-m', 'feat: ticket');
    const merged = loop.run('agent-loop.mjs', ['epic', 'merge', 'ABC-3', 'feat: ticket', '--into', 'epic-x']);
    assert.equal(merged.status, 0, merged.stdout);
    assert.equal(merged.json.id, 'ABC-3');
    assert.equal(existsSync(join(repo, '.claude', 'worktrees', 'ABC-3')), false);
    const pushed = loop.run('agent-loop.mjs', ['epic', 'push', 'epic-x']);
    assert.equal(pushed.status, 0, pushed.stdout);
    assert.ok(pushed.json.pushed > 0);
    const closed = loop.run('agent-loop.mjs', ['epic', 'close', 'epic-x']);
    assert.equal(closed.status, 0, closed.stdout);
    assert.equal(closed.json.removed, true);
    const missing = loop.run('agent-loop.mjs', ['epic', 'close', 'epic-x']);
    assert.equal(missing.status, 0, missing.stdout);
    assert.equal(missing.json.removed, false);
  } finally {
    loop.cleanup();
  }
});

test('epic merge refuses a ticket that is not based on the epic tip', () => {
  const { loop, repo, worktree } = repoWithWorktrees();
  try {
    worktree('epic-epic-x', 'epic-x');
    const ticket = worktree('ABC-3', 'abc-3-change', 'main');
    writeFileSync(join(ticket, 'ticket.txt'), 'x\n');
    git(ticket, 'add', 'ticket.txt');
    git(ticket, 'commit', '--quiet', '-m', 'feat: change');
    git(join(repo, '.claude', 'worktrees', 'epic-epic-x'), 'commit', '--allow-empty', '--quiet', '-m', 'chore: epic moved');
    const result = loop.run('agent-loop.mjs', ['epic', 'merge', 'ABC-3', 'feat: change', '--into', 'epic-x']);
    assert.equal(result.status, 3);
    assert.match(result.json.error, /not based on the tip/);
  } finally {
    loop.cleanup();
  }
});

test('worktree add fails when bootstrap fails, and epic close refuses uncommitted work', () => {
  const { loop, repo } = repoWithOrigin({ tracker: 'linear', team: 'ABC', bootstrap: 'false' });
  try {
    const added = loop.run('agent-loop.mjs', ['worktree', 'add', 'ABC-8', 'abc-8-work']);
    assert.equal(added.status, 1);
    assert.equal(added.json.ok, false);
    const opened = loop.run('agent-loop.mjs', ['epic', 'open', 'epic-y']);
    assert.equal(opened.status, 1);
    writeFileSync(join(repo, '.claude', 'worktrees', 'epic-epic-y', 'dirty.txt'), 'nope\n');
    const closed = loop.run('agent-loop.mjs', ['epic', 'close', 'epic-y']);
    assert.equal(closed.status, 1);
    assert.match(closed.json.error, /uncommitted changes/);
  } finally {
    loop.cleanup();
  }
});

test('a git failure ends in the JSON error, not a stack trace', () => {
  const { loop } = repoWithWorktrees();
  try {
    const result = loop.run('agent-loop.mjs', ['worktree', 'add', 'ABC-4', 'abc-4-x', '--base', 'no-such-ref']);
    assert.equal(result.status, 1);
    assert.equal(result.json.ok, false);
    assert.match(result.json.error, /no-such-ref/);
    assert.doesNotMatch(result.stderr, /at .*agent-loop\.mjs/);
  } finally {
    loop.cleanup();
  }
});
