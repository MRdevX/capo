import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = join(dirname(fileURLToPath(import.meta.url)), 'sec-scan.sh');
const gitPath = execFileSync('which', ['git'], { encoding: 'utf8' }).trim();

function repo() {
  const dir = mkdtempSync(join(tmpdir(), 'sec-scan-'));
  const git = (...args) => execFileSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args]);
  git('init', '-q', '-b', 'main');
  writeFileSync(join(dir, 'a.txt'), 'hello\n');
  git('add', '.');
  git('commit', '-q', '-m', 'init');
  git('checkout', '-q', '-b', 'feat');
  return dir;
}

function stubs(tools) {
  const bin = mkdtempSync(join(tmpdir(), 'sec-scan-bin-'));
  for (const [name, body] of Object.entries({ git: `exec ${gitPath} "$@"`, ...tools })) {
    writeFileSync(join(bin, name), `#!/bin/sh\n${body}\n`);
    chmodSync(join(bin, name), 0o755);
  }
  return bin;
}

function scan(dir, bin, args = ['main']) {
  const result = spawnSync('bash', [script, ...args], {
    cwd: dir,
    env: { PATH: `${bin}:/usr/bin:/bin`, HOME: dir },
    encoding: 'utf8',
  });
  return { status: result.status, out: result.stdout };
}

const leakOnSecret = 'grep -q SECRET "$2" && { echo "leak in $2"; exit 1; }; exit 0';

test('no base prints usage and exits 2', () => {
  assert.equal(scan(repo(), stubs({}), []).status, 2);
});

test('a branch with no changes is clean', () => {
  const { status, out } = scan(repo(), stubs({}));
  assert.equal(status, 0);
  assert.match(out, /no changed files/);
});

test('missing tools are named as skipped, not clean', () => {
  const dir = repo();
  writeFileSync(join(dir, 'b.txt'), 'more\n');
  const { status, out } = scan(dir, stubs({}));
  assert.equal(status, 0);
  assert.match(out, /secrets: skipped \(gitleaks not installed\)/);
  assert.match(out, /sast: skipped \(semgrep not installed\)/);
});

test('an uncommitted, untracked file with a secret fails the scan', () => {
  const dir = repo();
  writeFileSync(join(dir, 'b.txt'), 'SECRET\n');
  const { status, out } = scan(dir, stubs({ gitleaks: leakOnSecret }));
  assert.equal(status, 1);
  assert.match(out, /secrets: findings\nleak in b\.txt/);
});

test('workflow linters run only when a workflow changed', () => {
  const dir = repo();
  const bin = stubs({ gitleaks: 'exit 0', actionlint: 'echo "bad workflow"; exit 1' });
  writeFileSync(join(dir, 'b.txt'), 'more\n');
  assert.match(scan(dir, bin).out, /actions: skipped \(no workflow changed\)/);
  mkdirSync(join(dir, '.github', 'workflows'), { recursive: true });
  writeFileSync(join(dir, '.github', 'workflows', 'ci.yml'), 'on: push\n');
  const { status, out } = scan(dir, bin);
  assert.equal(status, 1);
  assert.match(out, /actionlint: findings\nbad workflow/);
  assert.match(out, /zizmor: skipped/);
});

const osv = (code) => `[ "$*" = "--lockfile uv.lock" ] || { echo "unexpected args: $*"; exit 2; }; echo "osv said"; exit ${code}`;

test('a changed lockfile goes to osv-scanner', () => {
  const dir = repo();
  writeFileSync(join(dir, 'uv.lock'), 'x\n');
  const { status, out } = scan(dir, stubs({ gitleaks: 'exit 0', 'osv-scanner': osv(1) }));
  assert.equal(status, 1);
  assert.match(out, /deps: findings\nosv said/);
});

test('osv-scanner errors are named as skipped, not findings', () => {
  const dir = repo();
  writeFileSync(join(dir, 'uv.lock'), 'x\n');
  const noPackages = scan(dir, stubs({ gitleaks: 'exit 0', 'osv-scanner': osv(128) }));
  assert.equal(noPackages.status, 0);
  assert.match(noPackages.out, /deps: skipped \(osv-scanner found no packages\)/);
  const failed = scan(dir, stubs({ gitleaks: 'exit 0', 'osv-scanner': osv(127) }));
  assert.equal(failed.status, 0);
  assert.match(failed.out, /deps: skipped \(osv-scanner failed\)\nosv said/);
});

test('semgrep runs with the given rule files and metrics off', () => {
  const dir = repo();
  writeFileSync(join(dir, 'b.txt'), 'more\n');
  const bin = stubs({ gitleaks: 'exit 0', semgrep: 'echo "$@"; exit 1' });
  assert.match(scan(dir, bin).out, /sast: skipped \(no rule files/);
  const result = spawnSync('bash', [script, 'main'], {
    cwd: dir,
    env: { PATH: `${bin}:/usr/bin:/bin`, HOME: dir, SEC_SCAN_SEMGREP_CONFIG: '/rules/a.yml /rules/b.yml' },
    encoding: 'utf8',
  });
  assert.equal(result.status, 1);
  assert.match(result.stdout, /scan --config \/rules\/a\.yml --config \/rules\/b\.yml --metrics=off/);
});

const historyLeak = '[ "$1" = git ] && { echo "leak in history"; exit 1; }; exit 0';

test('--all scans the history and every tracked lockfile and workflow, changed or not', () => {
  const dir = repo();
  const git = (...args) => execFileSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args]);
  mkdirSync(join(dir, '.github', 'workflows'), { recursive: true });
  writeFileSync(join(dir, '.github', 'workflows', 'ci.yml'), 'on: push\n');
  writeFileSync(join(dir, 'uv.lock'), 'x\n');
  git('add', '.');
  git('commit', '-q', '-m', 'lock');
  const bin = stubs({ gitleaks: historyLeak, 'osv-scanner': osv(1), actionlint: 'exit 0', semgrep: 'echo "$@"; exit 1' });
  const result = spawnSync('bash', [script, '--all'], {
    cwd: dir,
    env: { PATH: `${bin}:/usr/bin:/bin`, HOME: dir, SEC_SCAN_SEMGREP_CONFIG: '/rules/a.yml' },
    encoding: 'utf8',
  });
  assert.equal(result.status, 1);
  assert.match(result.stdout, /secrets \(history\): findings\nleak in history/);
  assert.match(result.stdout, /deps: findings\nosv said/);
  assert.match(result.stdout, /actionlint: clean/);
  assert.match(result.stdout, /--error --quiet \.\n/);
});

test('--all on a clean repo names what it had nothing to scan', () => {
  const { status, out } = scan(repo(), stubs({ gitleaks: 'exit 0' }), ['--all']);
  assert.equal(status, 0);
  assert.match(out, /secrets \(history\): clean/);
  assert.match(out, /deps: skipped \(no lockfile tracked\)/);
  assert.match(out, /actions: skipped \(no workflow tracked\)/);
});
