import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = join(dirname(fileURLToPath(import.meta.url)), 'diff-facts.sh');

function git(dir, ...args) {
  return execFileSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], { encoding: 'utf8' });
}

function write(dir, files) {
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), body);
  }
}

function repo(files = {}, { facts, parent } = {}) {
  const dir = parent ? join(parent, 'repo') : mkdtempSync(join(tmpdir(), 'diff-facts-'));
  mkdirSync(dir, { recursive: true });
  git(dir, 'init', '-q', '-b', 'main');
  write(dir, { 'README.md': '# x\n', ...(facts ? { 'AGENTS.md': `| Fact | Value |\n| ---- | ----- |\n${facts}\n` } : {}) });
  git(dir, 'add', '.');
  git(dir, 'commit', '-q', '-m', 'init');
  git(dir, 'checkout', '-q', '-b', 'feat');
  write(dir, files);
  return dir;
}

function facts(dir, args = ['main']) {
  const result = spawnSync('bash', [script, ...args], { cwd: dir, encoding: 'utf8' });
  const lines = result.stdout.split('\n');
  const value = (key) => lines.find((line) => line.startsWith(`${key}: `))?.slice(key.length + 2);
  const items = (key) => {
    const start = lines.findIndex((line) => line.startsWith(`${key}: `));
    const rest = lines.slice(start + 1);
    const end = rest.findIndex((line) => !line.startsWith('  '));
    return rest.slice(0, end === -1 ? rest.length : end).map((line) => line.trim());
  };
  return { status: result.status, out: result.stdout, err: result.stderr, value, items };
}

test('no base, or a base that does not resolve, exits 2', () => {
  assert.equal(facts(repo(), []).status, 2);
  const bad = facts(repo(), ['nope']);
  assert.equal(bad.status, 2);
  assert.match(bad.err, /no merge-base/);
});

test('an empty diff names no reviewers', () => {
  const { status, value } = facts(repo());
  assert.equal(status, 0);
  assert.equal(value('files'), '0');
  assert.equal(value('reviewers'), 'none');
});

test('the keys come in a fixed order', () => {
  const { out } = facts(repo({ 'src/a.ts': 'x\n' }));
  const keys = out.split('\n').filter((line) => /^[a-z_]+: /.test(line)).map((line) => line.split(':')[0]);
  assert.deepEqual(keys, ['files', 'lines', 'packages', 'tests_only', 'docs_only', 'migrations', 'security_surface', 'contracts', 'infra', 'reviewers']);
});

test('files and lines count committed, unstaged and untracked changes', () => {
  const dir = repo({ 'src/a.ts': 'one\ntwo\n' });
  git(dir, 'add', '.');
  git(dir, 'commit', '-q', '-m', 'a');
  write(dir, { 'README.md': '# y\n', 'src/b.ts': 'three\n' });
  const { value } = facts(dir);
  assert.equal(value('files'), '3');
  assert.equal(value('lines'), '+4 -1');
});

test('a head argument limits the diff to that commit', () => {
  const dir = repo({ 'src/a.ts': 'one\n' });
  git(dir, 'add', '.');
  git(dir, 'commit', '-q', '-m', 'a');
  write(dir, { 'src/b.ts': 'two\n' });
  assert.equal(facts(dir, ['main', 'HEAD']).value('files'), '1');
  assert.equal(facts(dir).value('files'), '2');
});

test('packages are two segments under apps, packages, services and libs, else one', () => {
  const { items } = facts(repo({ 'apps/api/src/a.ts': 'x\n', 'libs/core/b.ts': 'x\n', 'tools/c.ts': 'x\n', 'top.ts': 'x\n' }));
  assert.deepEqual(items('packages'), ['.', 'apps/api', 'libs/core', 'tools']);
});

test('docs only needs no reviewers, tests only still gets standards and spec', () => {
  const docs = facts(repo({ 'docs/guide.txt': 'x\n', 'notes/a.md': 'x\n' }));
  assert.equal(docs.value('docs_only'), 'yes');
  assert.equal(docs.value('reviewers'), 'none');
  const tests = facts(repo({ 'src/a.test.ts': 'x\n', 'tests/unit/b.py': 'x\n' }));
  assert.equal(tests.value('tests_only'), 'yes');
  assert.equal(tests.value('docs_only'), 'no');
  assert.equal(tests.value('security_surface'), 'none');
  assert.equal(tests.value('reviewers'), 'standards spec');
});

test('migrations are listed', () => {
  const { items } = facts(repo({ 'apps/api/src/migrations/001-add.ts': 'x\n', 'db/migrate/2_x.rb': 'x\n', 'report.sql': 'x\n', 'src/a.ts': 'x\n' }));
  assert.deepEqual(items('migrations'), ['apps/api/src/migrations/001-add.ts', 'db/migrate/2_x.rb', 'report.sql']);
});

test('a security surface in a file name adds the security reviewer, a plain file does not', () => {
  const hit = facts(repo({ 'src/auth/AuthGuard.ts': 'x\n', 'src/users/users.controller.ts': 'x\n', 'yarn.lock': 'x\n', 'src/catalog/dialog.ts': 'x\n' }));
  assert.deepEqual(hit.items('security_surface'), ['src/auth/AuthGuard.ts', 'src/users/users.controller.ts', 'yarn.lock']);
  assert.equal(hit.value('reviewers'), 'standards spec security');
  const plain = facts(repo({ 'src/catalog/dialog.ts': 'x\n', 'src/auth/auth.guard.spec.ts': 'x\n' }));
  assert.equal(plain.value('security_surface'), 'none');
  assert.equal(plain.value('reviewers'), 'standards spec');
});

test('infra files add the security reviewer', () => {
  const { items, value } = facts(repo({ 'infra/main.tf': 'x\n', 'Dockerfile': 'x\n', '.github/workflows/ci.yaml': 'x\n', 'deploy/chart/values-prod.yaml': 'x\n' }));
  assert.deepEqual(items('infra'), ['.github/workflows/ci.yaml', 'Dockerfile', 'deploy/chart/values-prod.yaml', 'infra/main.tf']);
  assert.equal(value('reviewers'), 'standards spec security');
});

test('contracts match the paths and globs of the Consumers fact', () => {
  const fact = '| Consumers | mobile app over `proto/**/*.proto` and `apps/api/src/public`, route `/users/v3`, see `~/notes/contracts.md` |';
  const dir = repo({ 'proto/users/v1/user.proto': 'x\n', 'apps/api/src/public/dto.ts': 'x\n', 'apps/api/src/private/a.ts': 'x\n' }, { facts: fact });
  const { items, value } = facts(dir);
  assert.deepEqual(items('contracts'), ['apps/api/src/public/dto.ts', 'proto/users/v1/user.proto']);
  assert.equal(value('reviewers'), 'standards spec security contracts');
  assert.equal(facts(repo({ 'src/plain.ts': 'x\n' }, { facts: fact })).value('contracts'), 'none');
});

test('no Consumers fact, or one without paths, is unknown, not none', () => {
  assert.equal(facts(repo({ 'src/a.ts': 'x\n' })).value('contracts'), 'unknown (no Consumers fact)');
  const prose = repo({ 'src/a.ts': 'x\n' }, { facts: '| Consumers | the mobile app, over REST |' });
  assert.equal(facts(prose).value('contracts'), 'unknown (the Consumers fact names no paths)');
});

test('the Consumers fact is also read from the parent folder', () => {
  const parent = mkdtempSync(join(tmpdir(), 'diff-facts-ws-'));
  writeFileSync(join(parent, 'CLAUDE.md'), '| Consumers | web app over `api/openapi.yaml` |\n');
  const dir = repo({ 'api/openapi.yaml': 'x\n' }, { parent });
  assert.deepEqual(facts(dir).items('contracts'), ['api/openapi.yaml']);
});

test('an untracked .env file is named but its lines are not read', () => {
  const { value, items } = facts(repo({ '.env.local': 'A=1\nB=2\nC=3\n', 'src/a.ts': 'x\n' }));
  assert.equal(value('files'), '2');
  assert.equal(value('lines'), '+1 -0');
  assert.deepEqual(items('security_surface'), ['.env.local']);
});
