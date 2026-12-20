import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const hooks = dirname(fileURLToPath(import.meta.url));

test('post-compact prints the branch, ticket and gate', () => {
  const dir = mkdtempSync(join(tmpdir(), 'post-compact-'));
  const git = (...args) => spawnSync('git', ['-C', dir, ...args], { encoding: 'utf8' });
  git('init', '-q', '-b', 'claude/abc-412-reminders');
  writeFileSync(join(dir, 'AGENTS.md'), '| Fact | Value |\n| Gate | `pnpm ci:affected` |\n');
  const result = spawnSync('bash', [join(hooks, 'post-compact.sh')], {
    env: { ...process.env, CLAUDE_PROJECT_DIR: dir },
    encoding: 'utf8',
  });
  assert.equal(result.status, 0);
  assert.match(result.stdout, /Branch: claude\/abc-412-reminders/);
  assert.match(result.stdout, /Ticket: ABC-412/);
  assert.match(result.stdout, /Gate: `pnpm ci:affected`/);
  assert.match(result.stdout, /AGENTS\.md/);
});

test('post-compact in a worktree reads the gate from the main checkout CLAUDE.local.md, bold or not', () => {
  const main = mkdtempSync(join(tmpdir(), 'post-compact-main-'));
  const git = (...args) => spawnSync('git', ['-C', main, ...args], { encoding: 'utf8' });
  git('init', '-q', '-b', 'main');
  git('-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-q', '--allow-empty', '-m', 'init');
  writeFileSync(join(main, 'CLAUDE.local.md'), '| Fact | Value |\n| **Gate** | `make check` |\n');
  const worktree = `${main}-wt`;
  git('worktree', 'add', '-q', '-b', 'claude/abc-7-gate', worktree);
  const result = spawnSync('bash', [join(hooks, 'post-compact.sh')], {
    env: { ...process.env, CLAUDE_PROJECT_DIR: worktree },
    encoding: 'utf8',
  });
  assert.equal(result.status, 0);
  assert.match(result.stdout, /Ticket: ABC-7/);
  assert.match(result.stdout, /Gate: `make check`/);
});

test('post-compact lists commits since the remote default branch', () => {
  const dir = mkdtempSync(join(tmpdir(), 'post-compact-'));
  const git = (...args) => spawnSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], { encoding: 'utf8' });
  const run = () => spawnSync('bash', [join(hooks, 'post-compact.sh')], { env: { ...process.env, CLAUDE_PROJECT_DIR: dir }, encoding: 'utf8' }).stdout;
  git('init', '-q', '-b', 'trunk');
  git('commit', '-q', '--allow-empty', '-m', 'base commit');
  git('update-ref', 'refs/remotes/origin/trunk', 'HEAD');
  git('symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/trunk');
  git('checkout', '-q', '-b', 'feat/abc-1-x');
  git('commit', '-q', '--allow-empty', '-m', 'branch commit');
  assert.match(run(), /Commits on this branch:\n {4}\w+ branch commit\n(?! {4})/);
  git('symbolic-ref', '-d', 'refs/remotes/origin/HEAD');
  assert.doesNotMatch(run(), /Commits on this branch/);
  git('update-ref', 'refs/remotes/origin/master', 'trunk');
  assert.match(run(), /Commits on this branch:\n {4}\w+ branch commit\n(?! {4})/);
});

test('post-compact finds the same Gate row as fact_rows in shared/scripts/lib/facts.sh', () => {
  const parent = mkdtempSync(join(tmpdir(), 'post-compact-parity-'));
  const dir = join(parent, 'repo');
  spawnSync('git', ['init', '-q', '-b', 'feat/abc-9-x', dir]);
  writeFileSync(join(parent, 'AGENTS.md'), '| Gate | `make parent` |\n');
  writeFileSync(join(dir, 'CLAUDE.local.md'), '| **Gate** | `pnpm "quoted" gate` |\n');
  const lib = join(hooks, '../../shared/scripts/lib');
  const shell = spawnSync('bash', ['-c', `. "${lib}/git.sh"; . "${lib}/facts.sh"; fact_files "$1" | while read -r f; do fact_rows Gate "$f"; done | head -1 | cut -d'|' -f3`, '-', dir], { encoding: 'utf8' });
  const hook = spawnSync('bash', [join(hooks, 'post-compact.sh')], { env: { ...process.env, CLAUDE_PROJECT_DIR: dir }, encoding: 'utf8' });
  assert.match(hook.stdout, /Gate: `pnpm "quoted" gate`\n/);
  assert.equal(`Gate: ${shell.stdout.trim()}`, /Gate: .*/.exec(hook.stdout)[0]);
});

test('post-compact reads a lowercase ticket only after a slash in the branch name', () => {
  const dir = mkdtempSync(join(tmpdir(), 'post-compact-'));
  spawnSync('git', ['init', '-q', '-b', 'release-2024', dir]);
  const result = spawnSync('bash', [join(hooks, 'post-compact.sh')], { env: { ...process.env, CLAUDE_PROJECT_DIR: dir }, encoding: 'utf8' });
  assert.match(result.stdout, /Branch: release-2024/);
  assert.doesNotMatch(result.stdout, /Ticket:/);
});
