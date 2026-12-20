import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const hooks = dirname(fileURLToPath(import.meta.url));
const which = (name) =>
  process.env.PATH.split(delimiter)
    .map((dir) => join(dir, name))
    .find((path) => existsSync(path));

// PATH holds only what the hook itself needs, so a formatter installed on this machine is never picked up.
const base = mkdtempSync(join(tmpdir(), 'format-base-'));
for (const tool of ['jq', 'grep']) symlinkSync(which(tool), join(base, tool));

function format(file, { files = {}, stubs = [], exit = 0 } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'format-on-edit-'));
  const bin = join(dir, '.stubs');
  const log = join(dir, '.log');
  mkdirSync(bin);
  writeFileSync(log, '');
  for (const [path, content] of Object.entries({ [file]: '', ...files })) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
  }
  const stub = `#!/bin/sh\necho "\${0##*/} $*" >> "${log}"\nexit ${exit}\n`;
  for (const name of stubs) {
    const path = name.includes('/') ? join(dir, name) : join(bin, name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, stub);
    chmodSync(path, 0o755);
  }
  const result = spawnSync(which('bash'), [join(hooks, 'format-on-edit.sh')], {
    input: JSON.stringify({ tool_input: { file_path: join(dir, file) } }),
    env: { PATH: [bin, base].join(delimiter), CLAUDE_PROJECT_DIR: dir },
    encoding: 'utf8',
  });
  assert.equal(result.status, 0);
  assert.equal(result.stdout + result.stderr, '');
  return readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map((line) => line.replace(`${dir}/`, ''));
}

const everything = ['yarn', 'pnpm', 'npx', 'ruff', 'uv', 'bundle', 'rubocop', 'standardrb', 'swift-format', 'node_modules/.bin/biome'];

test('biome wins where a biome config exists', () => {
  const ran = format('src/a.ts', { files: { 'biome.json': '{}', '.prettierrc': '{}', 'yarn.lock': '' }, stubs: everything });
  assert.deepEqual(ran, ['biome format --write --no-errors-on-unmatched src/a.ts']);
});

test('a biome config without its binary runs nothing', () => {
  const stubs = everything.filter((name) => !name.includes('biome'));
  assert.deepEqual(format('src/a.ts', { files: { 'biome.jsonc': '{}', '.prettierrc': '{}', 'yarn.lock': '' }, stubs }), []);
});

test('prettier config with yarn.lock runs yarn exec prettier', () => {
  const ran = format('src/a.vue', { files: { '.prettierrc': '{}', 'yarn.lock': '' }, stubs: everything });
  assert.deepEqual(ran, ['yarn exec prettier --write --ignore-unknown src/a.vue']);
});

test('the local prettier binary wins over the package manager', () => {
  const ran = format('src/a.ts', { files: { '.prettierrc': '{}', 'yarn.lock': '' }, stubs: [...everything, 'node_modules/.bin/prettier'] });
  assert.deepEqual(ran, ['prettier --write --ignore-unknown src/a.ts']);
});

const pnpRun = /^node --require \.\/\.pnp\.cjs --experimental-loader \.\/\.pnp\.loader\.mjs -e .+ -- /;

test('under yarn pnp, prettier runs through node with the pnp loader, not yarn exec', () => {
  const files = { '.prettierrc': '{}', 'yarn.lock': '', '.pnp.cjs': '', '.pnp.loader.mjs': '' };
  const ran = format('src/a.ts', { files, stubs: [...everything, 'node'] });
  assert.equal(ran.length, 1);
  assert.match(ran[0], pnpRun);
  assert.ok(ran[0].endsWith(' -- --write --ignore-unknown src/a.ts'));
});

test('under yarn pnp, a failing direct run falls back to yarn exec', () => {
  const files = { '.prettierrc': '{}', 'yarn.lock': '', '.pnp.cjs': '', '.pnp.loader.mjs': '' };
  const ran = format('src/a.ts', { files, stubs: [...everything, 'node'], exit: 1 });
  assert.match(ran[0], pnpRun);
  assert.deepEqual(ran.slice(1), ['yarn exec prettier --write --ignore-unknown src/a.ts']);
});

test('under yarn pnp, biome runs through node instead of being skipped', () => {
  const files = { 'biome.json': '{}', 'yarn.lock': '', '.pnp.cjs': '' };
  const stubs = [...everything.filter((name) => !name.includes('biome')), 'node'];
  const ran = format('src/a.ts', { files, stubs });
  assert.equal(ran.length, 1);
  assert.match(ran[0], /^node --require \.\/\.pnp\.cjs -e .+ -- format --write --no-errors-on-unmatched src\/a\.ts$/);
});

test('prettier dependency with pnpm-lock.yaml runs pnpm exec prettier', () => {
  const pkg = JSON.stringify({ devDependencies: { prettier: '^3.0.0' } });
  const ran = format('docs/a.md', { files: { 'package.json': pkg, 'pnpm-lock.yaml': '' }, stubs: everything });
  assert.deepEqual(ran, ['pnpm exec prettier --write --ignore-unknown docs/a.md']);
});

test('prettier config with package-lock.json runs npx --no-install', () => {
  const ran = format('a.yaml', { files: { 'prettier.config.mjs': '', 'package-lock.json': '{}' }, stubs: everything });
  assert.deepEqual(ran, ['npx --no-install prettier --write --ignore-unknown a.yaml']);
});

test('a prettier script alone is not a prettier project, and the script is never run', () => {
  const pkg = JSON.stringify({ scripts: { prettier: 'prettier --write .' } });
  assert.deepEqual(format('src/a.ts', { files: { 'package.json': pkg, 'yarn.lock': '' }, stubs: everything }), []);
});

test('prettier leaves file types it was not asked for alone', () => {
  assert.deepEqual(format('a.go', { files: { '.prettierrc': '{}', 'yarn.lock': '' }, stubs: everything }), []);
});

test('ruff.toml runs ruff format then ruff check --fix on the file', () => {
  const ran = format('app/a.py', { files: { 'ruff.toml': '' }, stubs: everything });
  assert.deepEqual(ran, ['ruff format --quiet app/a.py', 'ruff check --fix --quiet app/a.py']);
});

test('ruff in pyproject.toml with uv.lock runs through uv run', () => {
  const ran = format('app/a.py', { files: { 'pyproject.toml': '[tool.ruff]\n', 'uv.lock': '' }, stubs: everything });
  assert.deepEqual(ran, ['uv run --no-sync ruff format --quiet app/a.py', 'uv run --no-sync ruff check --fix --quiet app/a.py']);
});

test('a python project that does not name ruff is left alone', () => {
  assert.deepEqual(format('app/a.py', { files: { 'pyproject.toml': '[tool.black]\n' }, stubs: everything }), []);
});

test('Gemfile.lock with rubocop runs rubocop -A', () => {
  const ran = format('lib/a.rb', { files: { 'Gemfile.lock': 'GEM\n  specs:\n    rubocop (1.60.0)\n' }, stubs: everything });
  assert.deepEqual(ran, ['bundle exec rubocop -A lib/a.rb']);
});

test('Gemfile.lock with standard runs standardrb --fix', () => {
  const lock = 'GEM\n  specs:\n    rubocop (1.60.0)\n    standard (1.33.0)\n';
  assert.deepEqual(format('lib/a.rb', { files: { 'Gemfile.lock': lock }, stubs: everything }), ['bundle exec standardrb --fix lib/a.rb']);
});

test('rubocop runs directly where bundler is missing', () => {
  const ran = format('lib/a.rb', { files: { 'Gemfile.lock': '    rubocop (1.60.0)\n' }, stubs: ['rubocop'] });
  assert.deepEqual(ran, ['rubocop -A lib/a.rb']);
});

test('a ruby project without a linter in Gemfile.lock is left alone', () => {
  assert.deepEqual(format('lib/a.rb', { files: { 'Gemfile.lock': '    rake (13.0.0)\n' }, stubs: everything }), []);
});

test('swift files go to swift-format', () => {
  assert.deepEqual(format('A.swift', { stubs: everything }), ['swift-format format --in-place A.swift']);
});

test('a project with no formatter config runs nothing', () => {
  for (const file of ['a.ts', 'a.py', 'a.rb', 'a.md']) assert.deepEqual(format(file, { stubs: everything }), []);
});

test('a configured formatter that is not installed exits 0 silently', () => {
  assert.deepEqual(format('a.ts', { files: { '.prettierrc': '{}', 'yarn.lock': '' } }), []);
  assert.deepEqual(format('a.py', { files: { 'ruff.toml': '' } }), []);
  assert.deepEqual(format('a.rb', { files: { 'Gemfile.lock': '    rubocop (1.60.0)\n' } }), []);
  assert.deepEqual(format('a.swift'), []);
});

test('a failing formatter does not fail the hook', () => {
  const ran = format('a.py', { files: { 'ruff.toml': '' }, stubs: ['ruff'], exit: 1 });
  assert.deepEqual(ran, ['ruff format --quiet a.py', 'ruff check --fix --quiet a.py']);
});
