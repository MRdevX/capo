import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = join(dirname(fileURLToPath(import.meta.url)), 'facts-check.mjs');

function project(files) {
  const parent = mkdtempSync(join(tmpdir(), 'facts-check-'));
  const dir = join(parent, 'api');
  const all = { 'apps/api/src/main.ts': '', 'docs/stack.md': '', ...files };
  for (const [path, text] of Object.entries(all)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  const git = (...args) => execFileSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args]);
  git('init', '-q', '-b', 'main');
  git('add', '.');
  git('commit', '-q', '-m', 'init');
  return dir;
}

function check(dir, args = []) {
  const result = spawnSync(process.execPath, [script, ...args], { cwd: dir, env: { ...process.env, HOME: dirname(dir) }, encoding: 'utf8' });
  return { status: result.status, out: result.stdout, err: result.stderr };
}

test('facts that match the repo are clean', () => {
  const dir = project({
    'AGENTS.md': '| Fact | Value |\n| --- | --- |\n| Stack doc | `docs/stack.md` |\n| Endpoint sources | `apps/api/src/` |\n| Slice layout | `apps/<app>/src/`, `apps/*/src/**` |\n| Gate | `npm run check` |\n',
    'package.json': '{"scripts":{"check":"true"}}',
  });
  const { status, out } = check(dir);
  assert.equal(status, 0, out);
  assert.equal(out, 'facts-check: 0 stale, 0 not checked\n');
});

test('a missing path is stale with its file and line, also behind a glob or a placeholder', () => {
  const dir = project({
    'AGENTS.md': '# x\n\n| Stack doc | `docs/agent/stack.md` |\n| Slice layout | `apps/<name>/gone/` and `packages/<name>/src/`, also `apps/web/*/pages` |\n\nSee `apps/api/src/main.ts:12` and `src/old.ts`.\n',
  });
  const { status, out } = check(dir);
  assert.equal(status, 1);
  assert.match(out, /^AGENTS\.md:3: path `docs\/agent\/stack\.md` does not exist$/m);
  assert.match(out, /^AGENTS\.md:4: path `apps\/web\/\*\/pages` does not exist$/m);
  assert.match(out, /^AGENTS\.md:6: path `src\/old\.ts` does not exist$/m);
  assert.match(out, /^AGENTS\.md:4: path `packages\/<name>\/src\/` does not exist$/m);
  assert.doesNotMatch(out, /main\.ts|gone/);
  assert.match(out, /facts-check: 4 stale, 0 not checked/);
});

test('tokens that are not paths are left alone', () => {
  const dir = project({
    'AGENTS.md': 'Branch `feat/ABC-123-kebab`, remote `origin/main`, repo `acme/api`, route `/users/v3`, `https://example.com/a/b.md`,\n`yarn workspace @acme/api test`, `application/json`, `**/*.ts`, `<owner>/<repo>`.\n\n```bash\ncat `gone/file.txt`\n```\n',
  });
  const { status, out } = check(dir);
  assert.equal(status, 0, out);
});

test('a folder that only exists in git history is stale', () => {
  const dir = project({ 'legacy/backend/x.ts': '', 'AGENTS.md': 'Code lives in `legacy/backend`.\n' });
  execFileSync('git', ['-C', dir, 'rm', '-rq', 'legacy']);
  execFileSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'move']);
  const { status, out } = check(dir);
  assert.equal(status, 1);
  assert.match(out, /AGENTS\.md:1: path `legacy\/backend` does not exist/);
});

test('a rule glob that matches no tracked file is stale, in list, inline and brace form', () => {
  const dir = project({
    '.claude/rules/api.md': '---\npaths:\n  - "apps/api/**"\n  - "packages/backend/**"\n---\nText.\n',
    '.claude/rules/web.md': '---\npaths: apps/**/*.{js,ts}, apps/web/**/*.{vue,tsx}\n---\nText.\n',
  });
  const { status, out } = check(dir);
  assert.equal(status, 1);
  assert.match(out, /^\.claude\/rules\/api\.md:4: paths glob `packages\/backend\/\*\*` matches no tracked file$/m);
  assert.match(out, /^\.claude\/rules\/web\.md:2: paths glob `apps\/web\/\*\*\/\*\.\{vue,tsx\}` matches no tracked file$/m);
  assert.match(out, /facts-check: 2 stale/);
});

test('a command that is no script or target is stale; a possible binary is not checked', () => {
  const dir = project({
    'AGENTS.md': '| Gate | `yarn test:unit && yarn build:backend`, `npm run lint`, `pnpm run gone`, `make check`, `make deploy` |\n\nAlso `yarn install`, `yarn start:<service>`, `yarn stop:<service>`, `yarn vitest run x`, `yarn tsc`.\n',
    'package.json': '{"scripts":{"test:unit":"true","lint":"true","start:api":"true"},"devDependencies":{"vitest":"1"}}',
    Makefile: 'check: lint\n\ttrue\nVERSION := 1\n',
  });
  const { status, out } = check(dir);
  assert.equal(status, 1);
  assert.match(out, /AGENTS\.md:1: `yarn build:backend`: no such script in package\.json/);
  assert.match(out, /AGENTS\.md:1: `pnpm run gone`: no such script in package\.json/);
  assert.match(out, /AGENTS\.md:1: `make deploy`: no such target in Makefile/);
  assert.match(out, /AGENTS\.md:3: `yarn stop:<\.\.\.>`: no package\.json script starts with `stop:`/);
  assert.match(out, /AGENTS\.md:3: not checked: `yarn tsc`/);
  assert.doesNotMatch(out, /test:unit|lint`|make check|install|start:|vitest/);
  assert.match(out, /facts-check: 4 stale, 1 not checked/);
});

const MAP = `| Key | Scope |
| --- | --- |
| \`main-prod\` | cluster |
| \`main-staging\` | cluster |

| Service | Source | Logs |
| --- | --- | --- |
| \`api\` | \`apps/api\` | \`main-*\` |
| \`web\` | \`apps/web\` | \`main-prod\` |
| \`video\` | \`media/apps/video\` | \`edge-prod\` |
| \`mail\` | \`mailer/src\` | none |
| \`jobs\` | \`media/apps/<name>\` | \`main-staging\` |
| \`player\` | media \`apps/encoder\`, media \`apps/player\` | \`main-prod\` (field \`status\`) |
| \`push\` | notifier \`src/push\` | none |
`;

test('service map: a missing source and an unknown key are stale, another repo is checked beside this one or not checked', () => {
  const dir = project({ 'AGENTS.md': '| Service map | `docs/services.md` |\n', 'docs/services.md': MAP });
  mkdirSync(join(dirname(dir), 'media/apps/encoder'), { recursive: true });
  const { status, out } = check(dir);
  assert.equal(status, 1);
  assert.match(out, /^docs\/services\.md:9: source `apps\/web` does not exist$/m);
  assert.match(out, /^docs\/services\.md:10: source `media\/apps\/video` does not exist in sibling repo media$/m);
  assert.match(out, /^docs\/services\.md:10: key `edge-prod` has no row in a Key table$/m);
  assert.match(out, /^docs\/services\.md:11: not checked: source `mailer\/src`/m);
  assert.match(out, /^docs\/services\.md:13: source `apps\/player` does not exist in sibling repo media$/m);
  assert.match(out, /^docs\/services\.md:14: not checked: source notifier `src\/push`/m);
  assert.doesNotMatch(out, /`apps\/api`|main-|<name>|encoder|status/);
  assert.match(out, /facts-check: 4 stale, 2 not checked/);
});

test('a home path and an absolute path under the home or parent folder are stale when missing', () => {
  const dir = project({});
  const home = dirname(dir);
  writeFileSync(join(home, 'present-key.pem'), 'ok\n');
  writeFileSync(join(dir, 'AGENTS.md'), `Keys live in \`~/missing-key.pem\` and \`~/present-key.pem\`.\nSee \`${join(home, 'gone.md')}\` and \`${join(home, 'also-gone.md')}\`.\n`);
  execFileSync('git', ['-C', dir, 'add', 'AGENTS.md']);
  execFileSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'facts']);
  const { status, out } = check(dir);
  assert.equal(status, 1);
  assert.match(out, /path `~\/missing-key\.pem` does not exist/);
  assert.doesNotMatch(out, /present-key/);
  assert.match(out, new RegExp(`path \`${join(home, 'gone.md').replaceAll('/', '\\/')}\` does not exist`));
  assert.match(out, new RegExp(`path \`${join(home, 'also-gone.md').replaceAll('/', '\\/')}\` does not exist`));
});

test('files of the parent folder and files passed as arguments are read; no facts file exits 2', () => {
  const dir = project({});
  const parent = dirname(dir);
  mkdirSync(join(parent, 'web/src'), { recursive: true });
  writeFileSync(join(parent, 'CLAUDE.md'), 'Web code is in `src/` and `web/src/`, docs in `docs/stack.md`, old in `web/gone.md`. Run `yarn nope:x`.\n');
  const first = check(dir);
  assert.equal(first.status, 1);
  assert.match(first.out, /CLAUDE\.md:1: path `web\/gone\.md` does not exist/);
  assert.match(first.out, /facts-check: 1 stale/);
  writeFileSync(join(parent, 'extra.md'), 'See `apps/api/missing.ts`.\n');
  assert.match(check(dir, [join(parent, 'extra.md')]).out, /extra\.md:1: path `apps\/api\/missing\.ts` does not exist/);
  assert.equal(check(dir, [join(parent, 'absent.md')]).status, 2);
  const empty = check(project({}));
  assert.equal(empty.status, 2);
  assert.match(empty.err, /nothing to check/);
});
