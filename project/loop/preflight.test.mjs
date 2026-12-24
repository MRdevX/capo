import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { loopRepo } from './fixtures/loop-repo.mjs';

const SIGNS = `cat >/dev/null\necho '[GNUPG:] SIG_CREATED ' >&2\necho '-----BEGIN PGP SIGNATURE-----'\necho '-----END PGP SIGNATURE-----'`;

function script(path, body) {
  writeFileSync(path, `#!/bin/sh\n${body}\n`);
  chmodSync(path, 0o755);
  return path;
}

function checkout({ signer } = {}) {
  const loop = loopRepo({ tracker: 'github' });
  const git = (...args) => execFileSync('git', args, { cwd: loop.repo, encoding: 'utf8', stdio: 'pipe' }).trim();
  const origin = join(loop.root, 'origin.git');
  const temp = join(loop.root, 'tmp');
  mkdirSync(temp);
  git('init', '--quiet', '--bare', origin);
  git('remote', 'set-url', 'origin', origin);
  git('config', 'user.email', 'test@example.test');
  git('config', 'user.name', 'test');
  git('config', 'commit.gpgsign', 'false');
  git('commit', '--quiet', '--allow-empty', '-m', 'chore: base');
  if (signer) {
    git('config', 'commit.gpgsign', 'true');
    git('config', 'gpg.format', 'openpgp');
    git('config', 'gpg.program', script(join(loop.root, 'signer'), signer));
  }
  const env = { GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null', TMPDIR: temp };
  return {
    ...loop,
    git,
    origin,
    temp,
    preflight: (args = [], extra = {}) => loop.run('preflight.mjs', args, { env: { ...env, ...extra } }),
  };
}

function withCheckout(options, check) {
  const repo = checkout(options);
  try {
    check(repo);
  } finally {
    repo.cleanup();
  }
}

test('passes when the signer signs and origin takes the push, and leaves nothing behind', () => {
  withCheckout({ signer: SIGNS }, ({ preflight, git, origin, temp }) => {
    const before = git('rev-parse', 'HEAD');
    const { status, json, stdout } = preflight();
    assert.equal(status, 0, stdout);
    assert.deepEqual(json, {
      ok: true,
      commit: { ok: true, signing: true, format: 'openpgp' },
      push: { ok: true, remote: origin },
    });
    assert.equal(git('rev-parse', 'HEAD'), before);
    assert.equal(git('ls-remote', 'origin'), '');
    assert.deepEqual(readdirSync(temp), []);
  });
});

test('a signer that refuses fails the commit check with its own message', () => {
  withCheckout({ signer: 'echo "agent is locked" >&2\nexit 1' }, ({ preflight }) => {
    const { status, json } = preflight();
    assert.equal(status, 1);
    assert.equal(json.commit.ok, false);
    assert.match(json.commit.error, /agent is locked/);
    assert.equal(json.push.ok, true);
  });
});

test('a signer that never answers is cut off at the timeout and killed', () => {
  withCheckout({ signer: 'echo $$ > "$SIGNER_PID"\nexec sleep 60' }, ({ preflight, root }) => {
    const pidFile = join(root, 'signer.pid');
    const started = Date.now();
    const { status, json } = preflight(['--timeout', '2'], { SIGNER_PID: pidFile });
    assert.ok(Date.now() - started < 20_000);
    assert.equal(status, 1);
    assert.match(json.commit.error, /no answer within 2 seconds/);
    assert.ok(existsSync(pidFile));
    const state = () => {
      try {
        return execFileSync('ps', ['-o', 'stat=', '-p', readFileSync(pidFile, 'utf8').trim()], { encoding: 'utf8' }).trim();
      } catch {
        return '';
      }
    };
    assert.match(state(), /^(Z.*)?$/);
  });
});

test('with signing off an unsigned commit passes', () => {
  withCheckout({}, ({ preflight }) => {
    const { status, json } = preflight();
    assert.equal(status, 0);
    assert.deepEqual(json.commit, { ok: true, signing: false, format: null });
  });
});

test('an origin that cannot be reached fails the push check and hides credentials', () => {
  withCheckout({ signer: SIGNS }, ({ preflight, git }) => {
    git('remote', 'set-url', 'origin', 'http://someone:secret@127.0.0.1:1/app.git');
    const { status, json, stdout } = preflight();
    assert.equal(status, 1);
    assert.equal(json.commit.ok, true);
    assert.equal(json.push.ok, false);
    assert.equal(json.push.remote, 'http://127.0.0.1:1/app.git');
    assert.notEqual(json.push.error, '');
    assert.doesNotMatch(stdout, /secret/);
  });
});

test('hooks do not run in either check', () => {
  withCheckout({}, ({ preflight, git, repo, root }) => {
    const ran = join(root, 'hook-ran');
    const hooks = join(root, 'hooks');
    mkdirSync(hooks);
    for (const name of ['pre-commit', 'pre-push']) script(join(hooks, name), `touch "${ran}"\nexit 1`);
    git('config', 'core.hooksPath', hooks);
    assert.equal(preflight().status, 0, repo);
    assert.equal(existsSync(ran), false);
  });
});

test('a timeout that is not a number is a usage error', () => {
  withCheckout({}, ({ preflight }) => {
    const { status, json } = preflight(['--timeout', 'soon']);
    assert.equal(status, 1);
    assert.match(json.error, /Usage/);
  });
});
