import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const wrapper = join(dirname(fileURLToPath(import.meta.url)), 'house-rules-wrapper.mjs');
const projectRoot = dirname(dirname(wrapper));

function setup() {
  const root = mkdtempSync(join(tmpdir(), 'wrapper-'));
  const home = mkdtempSync(join(tmpdir(), 'wrapper-home-'));
  const bin = join(root, 'bin');
  mkdirSync(bin);
  const gitLog = join(root, 'git.log');
  const marker = join(root, 'cli.json');
  writeFileSync(gitLog, '');
  writeFileSync(
    join(bin, 'git'),
    `#!/bin/sh
echo "$@" >> "${gitLog}"
if [ "$1" = clone ]; then
  dest=""
  for arg in "$@"; do dest="$arg"; done
  mkdir -p "$dest/tools/cli"
  cat > "$dest/tools/cli/house-rules.mjs" << 'EOF'
import { writeFileSync } from 'node:fs';
writeFileSync(process.env.WRAPPER_MARKER, JSON.stringify(process.argv.slice(2)));
EOF
  exit 0
fi
if [ "$1" = "-C" ] && [ "$3" = pull ]; then
  exit "\${WRAPPER_PULL_STATUS:-0}"
fi
exit 0
`,
  );
  chmodSync(join(bin, 'git'), 0o755);
  return { home, bin, gitLog, marker };
}

function run(envSetup, args, env = {}) {
  return spawnSync(process.execPath, [wrapper, ...args], {
    encoding: 'utf8',
    env: {
      ...process.env,
      HOME: envSetup.home,
      PATH: `${envSetup.bin}:${process.env.PATH}`,
      WRAPPER_MARKER: envSetup.marker,
      HOUSE_RULES_REPO: 'https://example.test/house-rules.git',
      ...env,
    },
  });
}

function installCli(checkout, relative = 'tools/cli/house-rules.mjs') {
  mkdirSync(join(checkout, relative, '..'), { recursive: true });
  writeFileSync(
    join(checkout, relative),
    "import { writeFileSync } from 'node:fs';\nwriteFileSync(process.env.WRAPPER_MARKER, JSON.stringify(process.argv.slice(2)));\n",
  );
}

test('a missing checkout is cloned and sync receives the project root', () => {
  const envSetup = setup();
  const result = run(envSetup, []);
  assert.equal(result.status, 0, result.stderr);
  assert.match(readFileSync(envSetup.gitLog, 'utf8'), /clone --quiet https:\/\/example.test\/house-rules.git/);
  assert.deepEqual(JSON.parse(readFileSync(envSetup.marker, 'utf8')), ['sync', `--project=${projectRoot}`]);
});

test('an existing default checkout is pulled before the CLI runs', () => {
  const envSetup = setup();
  const checkout = join(envSetup.home, '.house-rules');
  installCli(checkout);
  const result = run(envSetup, ['sync', '--dry-run']);
  assert.equal(result.status, 0, result.stderr);
  assert.match(readFileSync(envSetup.gitLog, 'utf8'), new RegExp(`-C ${checkout} pull --quiet --ff-only`));
  assert.deepEqual(JSON.parse(readFileSync(envSetup.marker, 'utf8')), ['sync', `--project=${projectRoot}`, '--dry-run']);
});

test('a failed pull keeps the checkout already there and still runs the CLI', () => {
  const envSetup = setup();
  installCli(join(envSetup.home, '.house-rules'));
  const result = run(envSetup, ['status'], { WRAPPER_PULL_STATUS: '1' });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /could not update/);
  assert.deepEqual(JSON.parse(readFileSync(envSetup.marker, 'utf8')), ['status']);
});

test('HOUSE_RULES_DIR skips the pull and a missing CLI exits 1', () => {
  const envSetup = setup();
  const checkout = mkdtempSync(join(tmpdir(), 'wrapper-dir-'));
  const missing = run(envSetup, ['sync'], { HOUSE_RULES_DIR: checkout });
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /has no tools\/cli\/house-rules.mjs/);
  assert.equal(readFileSync(envSetup.gitLog, 'utf8'), '');
});

test('the older bin/house-rules.mjs path still runs when tools/cli is absent', () => {
  const envSetup = setup();
  const checkout = mkdtempSync(join(tmpdir(), 'wrapper-bin-'));
  installCli(checkout, 'bin/house-rules.mjs');
  const result = run(envSetup, ['install'], { HOUSE_RULES_DIR: checkout });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(readFileSync(envSetup.marker, 'utf8')), ['install']);
});
