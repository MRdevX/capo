import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = join(dirname(fileURLToPath(import.meta.url)), 'facts-route.sh');

const MAP = `# Services

## Log sources

| Key | Scope | Filter |
| --- | --- | --- |
| \`main-staging\` | \`acme-staging\` | container |
| \`main-prod\` | \`acme-prod\` | container |
| \`edge-prod\` | \`acme-prod\` | \`logName="edge"\` |

## Error trackers

| Key | Instance |
| --- | --- |
| \`hosted\` | \`acme.example.com\` |
| \`self\` | \`errors.example.com\`, VPN |

## Services

| Service | Source | Runs on | Logs | Errors |
| --- | --- | --- | --- | --- |
| \`api\`, \`api-worker\` | \`apps/api\` | main cluster | \`main-*\` | \`hosted\` |
| \`video\` | \`apps/video\` | edge cluster | \`edge-prod\` | \`self\` |
| \`web\` | \`apps/<name>\` | main cluster | \`main-prod\` | none |
| Batch runner | \`jobs/batch\` | main cluster | \`main-prod\` | none |
`;

function project(facts = '| Service map | `docs/services.md` |') {
  const dir = mkdtempSync(join(tmpdir(), 'facts-route-'));
  execFileSync('git', ['-C', dir, 'init', '-q', '-b', 'main']);
  mkdirSync(join(dir, 'docs'));
  writeFileSync(join(dir, 'docs/services.md'), MAP);
  writeFileSync(join(dir, 'AGENTS.md'), `# x\n\n| Fact | Value |\n| ---- | ----- |\n${facts}\n`);
  return dir;
}

function route(dir, args, env = {}) {
  const result = spawnSync('bash', [script, ...args], { cwd: dir, env: { ...process.env, SERVICE_MAP: '', ...env }, encoding: 'utf8' });
  return { status: result.status, out: result.stdout, err: result.stderr };
}

test('a bold Service map fact is found, as facts-check finds it', () => {
  const { status, out } = route(project('| **Service map** | `docs/services.md` |'), ['video']);
  assert.equal(status, 0);
  assert.match(out, /\| `video` \| `apps\/video` \|/);
});

test('a service name prints its row and only the key rows it names', () => {
  const { status, out } = route(project(), ['video']);
  assert.equal(status, 0);
  assert.match(out, /\| `video` \| `apps\/video` \|/);
  assert.match(out, /\| `edge-prod` \|/);
  assert.match(out, /\| `self` \|/);
  assert.doesNotMatch(out, /`main-prod`|`hosted`|`api`/);
});

test('a second name in the cell, a plain-text name and any letter case match', () => {
  assert.match(route(project(), ['API-Worker']).out, /\| `api`, `api-worker` \|/);
  assert.match(route(project(), ['batch runner']).out, /\| Batch runner \|/);
});

test('a key ending in * pulls every key row with that prefix', () => {
  const { out } = route(project(), ['api']);
  assert.match(out, /`main-staging`/);
  assert.match(out, /`main-prod`/);
  assert.doesNotMatch(out, /`edge-prod`/);
});

test('a path resolves to the row with the longest source path it lies under', () => {
  assert.match(route(project(), ['apps/video/src/session.ts']).out, /\| `video` \|/);
  const fallback = route(project(), ['apps/billing/src/index.ts']);
  assert.match(fallback.out, /\| `web` \|/);
  assert.doesNotMatch(fallback.out, /\| `video` \|/);
});

test('no row exits 1 and says so, no map exits 2', () => {
  const missing = route(project(), ['ghost']);
  assert.equal(missing.status, 1);
  assert.match(missing.err, /no row for ghost/);
  assert.equal(missing.out, '');
  const none = route(project('| Gate | `make check` |'), ['api']);
  assert.equal(none.status, 2);
  assert.match(none.err, /no service map/);
});

test('the map comes from the argument, then SERVICE_MAP, then the fact, also from the parent folder', () => {
  const dir = project('| Gate | `make check` |');
  const map = join(dir, 'docs/services.md');
  assert.equal(route(dir, ['api', map]).status, 0);
  assert.equal(route(dir, ['api'], { SERVICE_MAP: map }).status, 0);
  const parent = mkdtempSync(join(tmpdir(), 'facts-route-ws-'));
  const repo = join(parent, 'repo');
  mkdirSync(repo);
  execFileSync('git', ['-C', repo, 'init', '-q', '-b', 'main']);
  writeFileSync(join(parent, 'services.md'), MAP);
  writeFileSync(join(parent, 'CLAUDE.md'), '| Service map | `services.md`: one row per service |\n');
  assert.equal(route(repo, ['video']).status, 0);
});
