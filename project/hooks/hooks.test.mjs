import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const hooks = dirname(fileURLToPath(import.meta.url));
const project = '/work/project';

function guard(command, env = {}, cwd = project) {
  const result = spawnSync('bash', [join(hooks, 'guard-bash.sh')], {
    input: JSON.stringify({ cwd, tool_input: { command } }),
    env: { ...process.env, CLAUDE_PROJECT_DIR: project, DATABASE_URL: '', ...env },
    encoding: 'utf8',
  });
  return result.status;
}

const blocked = [
  'git push --force origin claude/x',
  'git push -f',
  'git push --force-with-lease origin feat',
  'git push origin +feat',
  'git push origin main',
  'git push origin HEAD:main',
  'cd apps/api && git push origin master',
  'git -C /work/project push origin main',
  'wrangler deploy',
  'pnpm exec wrangler deploy --env production',
  'wrangler d1 execute db --remote --command "select 1"',
  'terraform apply -auto-approve',
  'rm -rf /',
  'rm -rf ~/projects',
  'rm -fr /Users/someone/other',
  'rm -rf ../sibling',
  'psql postgres://user@prod.example.com/db -c "DROP TABLE users"',
];

const allowed = [
  'git push -u origin claude/hooks',
  'git push origin feature/main-menu',
  'git status',
  'wrangler dev',
  'wrangler d1 execute db --local --command "select 1"',
  'terraform plan',
  'rm -rf node_modules dist',
  'rm -rf /work/project/.turbo',
  'rm -rf /private/tmp/claude-501/scratch',
  'rm file.txt',
  'psql postgres://postgres@localhost:5432/app -c "TRUNCATE TABLE jobs"',
  'echo "git push origin main is blocked"',
];

for (const command of blocked) {
  test(`blocks: ${command}`, () => assert.equal(guard(command), 2));
}

for (const command of allowed) {
  test(`allows: ${command}`, () => assert.equal(guard(command), 0));
}

test('blocks DROP when DATABASE_URL points at a remote host', () => {
  assert.equal(guard('psql -c "DROP TABLE users"', { DATABASE_URL: 'postgres://u@db.neon.tech/x' }), 2);
});

const hasGitleaks = spawnSync('gitleaks', ['version']).status === 0;

test('blocks a commit whose staged changes contain a secret', { skip: !hasGitleaks }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'guard-leak-'));
  const git = (...args) => spawnSync('git', ['-C', dir, ...args], { encoding: 'utf8' });
  git('init', '-q');
  writeFileSync(join(dir, 'clean.txt'), 'hello\n');
  git('add', 'clean.txt');
  assert.equal(guard('git commit -m clean', {}, dir), 0);
  writeFileSync(join(dir, 'config.js'), "const key = 'ghp_" + 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8' + "';\n");
  git('add', 'config.js');
  assert.equal(guard('git commit -m leak', {}, dir), 2);
  assert.equal(guard(`git -C ${dir} commit -m leak`, {}, '/'), 2);
});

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
