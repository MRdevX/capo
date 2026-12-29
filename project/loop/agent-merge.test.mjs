import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loopRepo } from './fixtures/loop-repo.mjs';

const REPO = 'repos/{owner}/{repo}';
const SHA = 'abc123';

function pull(overrides = {}) {
  return {
    number: 5,
    html_url: 'https://github.com/example/app/pull/5',
    title: 'A change',
    state: 'open',
    draft: false,
    mergeable: true,
    mergeable_state: 'clean',
    head: { ref: 'feature/5-a-change', sha: SHA, repo: { full_name: 'example/app' } },
    base: { repo: { full_name: 'example/app' } },
    ...overrides,
  };
}

function prRoutes({ repo = REPO, pr = pull(), conclusion = 'success' } = {}) {
  return {
    [`GET ${repo}/pulls/5`]: { body: pr },
    [`GET ${repo}/pulls/5/reviews?per_page=100`]: { body: [[]] },
    [`GET ${repo}/commits/${SHA}/check-runs?per_page=100`]: {
      body: [{ check_runs: [{ name: 'verify', status: 'completed', conclusion, html_url: 'u', check_suite: { id: 1 } }] }],
    },
    [`GET ${repo}/actions/runs?head_sha=${SHA}&per_page=100`]: { body: [{ workflow_runs: [{ check_suite_id: 1, name: 'Verify' }] }] },
    [`GET ${repo}/commits/${SHA}/statuses?per_page=100`]: { body: [[]] },
    [`GET ${repo}`]: { body: { allow_squash_merge: false, allow_merge_commit: true } },
    [`PUT ${repo}/pulls/5/merge`]: { body: { merged: true } },
    [`DELETE ${repo}/git/refs/heads/feature/5-a-change`]: { body: '' },
  };
}

function withRepo(routes, check, config = {}) {
  const loop = loopRepo({ tracker: 'github', ...config });
  try {
    loop.routes(routes);
    check(loop);
  } finally {
    loop.cleanup();
  }
}

test('merge lands a green PR with the method the repository allows, then deletes its branch', () => {
  withRepo(prRoutes(), (loop) => {
    const result = loop.run('agent-merge.mjs', ['merge', '5']);
    assert.equal(result.status, 0, result.stdout);
    assert.equal(result.json.outcome, 'merged');
    const calls = loop.ghCalls();
    assert.deepEqual(calls.find((call) => call.method === 'PUT').body, { merge_method: 'merge', sha: SHA });
    assert.ok(calls.some((call) => call.method === 'DELETE'));
  });
});

test('merge refuses a red PR with exit 4 and names the failing check', () => {
  withRepo(prRoutes({ conclusion: 'failure' }), (loop) => {
    const result = loop.run('agent-merge.mjs', ['merge', '5']);
    assert.equal(result.status, 4);
    assert.deepEqual(result.json.failing.map((check) => check.name), ['verify']);
    assert.ok(!loop.ghCalls().some((call) => call.method === 'PUT'));
  });
});

test('merge reports a draft PR as blocked with exit 6', () => {
  withRepo(prRoutes({ pr: pull({ draft: true }) }), (loop) => {
    const result = loop.run('agent-merge.mjs', ['merge', '5']);
    assert.equal(result.status, 6);
    assert.equal(result.json.reason, 'still a draft');
  });
});

test('with required checks merge marks a draft ready before it waits for them', () => {
  const draft = pull({ draft: true });
  withRepo(
    { ...prRoutes(), [`GET ${REPO}/pulls/5`]: { sequence: [{ body: draft }, { body: pull() }] }, 'pr ready': {} },
    (loop) => {
      const result = loop.run('agent-merge.mjs', ['merge', '5']);
      assert.equal(result.status, 0, result.stdout);
      assert.equal(result.json.outcome, 'merged');
      const calls = loop.ghCalls();
      const ready = calls.findIndex((call) => call.key === 'pr ready');
      assert.deepEqual(calls[ready].args, ['pr', 'ready', '5']);
      assert.ok(ready < calls.findIndex((call) => call.path?.includes('/check-runs')));
    },
    { requiredChecks: ['verify'] },
  );
});

test('with required checks a draft that cannot be marked ready is blocked, and nothing waits', () => {
  withRepo(
    { ...prRoutes({ pr: pull({ draft: true }) }), 'pr ready': { status: 1, stderr: 'GraphQL is blocked' } },
    (loop) => {
      const result = loop.run('agent-merge.mjs', ['merge', '5']);
      assert.equal(result.status, 6, result.stdout);
      assert.match(result.json.reason, /ready for review: GraphQL is blocked/);
      assert.ok(!loop.ghCalls().some((call) => call.path?.includes('/check-runs')));
    },
    { requiredChecks: ['verify'] },
  );
});

test('a PR URL of another repository is read and merged there', () => {
  const repo = 'repos/other/lib';
  withRepo(prRoutes({ repo }), (loop) => {
    const result = loop.run('agent-merge.mjs', ['merge', 'https://github.com/other/lib/pull/5']);
    assert.equal(result.status, 0, result.stdout);
    assert.ok(loop.ghCalls().every((call) => !call.path || call.path.startsWith(repo)));
  });
});

test('main-health exits 7 when the last run on main failed', () => {
  const run = { status: 'completed', conclusion: 'failure', headSha: SHA, url: 'u', createdAt: 'then' };
  withRepo({ 'run list': { body: [run] } }, (loop) => {
    const result = loop.run('agent-merge.mjs', ['main-health']);
    assert.equal(result.status, 7);
    assert.equal(result.json.state, 'red');
  });
});

test('main-health is green when the last run on main passed', () => {
  const run = { status: 'completed', conclusion: 'success', headSha: SHA, url: 'u', createdAt: 'then' };
  withRepo({ 'run list': { body: [run] } }, (loop) => {
    const result = loop.run('agent-merge.mjs', ['main-health']);
    assert.equal(result.status, 0);
    assert.equal(result.json.state, 'green');
  });
});

test('main-health reports when no Main run exists yet, and when the last run is still going', () => {
  withRepo({ 'run list': { body: [] } }, (loop) => {
    const none = loop.run('agent-merge.mjs', ['main-health']);
    assert.equal(none.status, 0, none.stdout);
    assert.equal(none.json.state, 'none');
  });
  const run = { status: 'in_progress', conclusion: null, headSha: SHA, url: 'https://example.test/run', createdAt: 'then' };
  withRepo({ 'run list': { body: [run] } }, (loop) => {
    const running = loop.run('agent-merge.mjs', ['main-health']);
    assert.equal(running.status, 0, running.stdout);
    assert.equal(running.json.state, 'running');
    assert.equal(running.json.run, 'https://example.test/run');
  });
});

test('merge refuses a missing PR, an unknown command, a failed merge, and a repository with no merge method', () => {
  withRepo(prRoutes(), (loop) => {
    const missing = loop.run('agent-merge.mjs', ['merge']);
    assert.equal(missing.status, 1);
    assert.match(missing.json.error, /merge needs a PR number or URL/);
    const usage = loop.run('agent-merge.mjs', ['dance']);
    assert.equal(usage.status, 1);
    assert.match(usage.json.error, /Usage: agent-merge.mjs/);
  });
  withRepo({ ...prRoutes(), [`PUT ${REPO}/pulls/5/merge`]: { status: 1, stderr: 'conflict' } }, (loop) => {
    const failed = loop.run('agent-merge.mjs', ['merge', '5']);
    assert.equal(failed.status, 1);
    assert.match(failed.json.error, /the merge failed: conflict/);
  });
  withRepo({ ...prRoutes(), [`GET ${REPO}`]: { body: { allow_squash_merge: false, allow_merge_commit: false, allow_rebase_merge: false } } }, (loop) => {
    const none = loop.run('agent-merge.mjs', ['merge', '5']);
    assert.equal(none.status, 1);
    assert.match(none.json.error, /allows no merge method/);
  });
});

test('merge reports a behind branch as blocked when GitHub cannot update it', () => {
  withRepo(
    {
      ...prRoutes({ pr: pull({ mergeable_state: 'behind' }) }),
      [`PUT ${REPO}/pulls/5/update-branch`]: { status: 1, stderr: 'update refused' },
    },
    (loop) => {
      const result = loop.run('agent-merge.mjs', ['merge', '5']);
      assert.equal(result.status, 6);
      assert.equal(result.json.outcome, 'blocked');
      assert.match(result.json.reason, /behind main and the branch update failed: update refused/);
      assert.ok(!loop.ghCalls().some((call) => call.path?.endsWith('/merge')));
    },
  );
});

test('merge updates a behind branch, re-checks it, and then lands it', () => {
  const behind = pull({ mergeable_state: 'behind' });
  withRepo(
    {
      ...prRoutes(),
      [`GET ${REPO}/pulls/5`]: { sequence: [{ body: behind }, { body: pull() }] },
      [`PUT ${REPO}/pulls/5/update-branch`]: { body: { message: 'Updating' } },
    },
    (loop) => {
      const result = loop.run('agent-merge.mjs', ['merge', '5']);
      assert.equal(result.status, 0, result.stderr || result.stdout);
      assert.equal(result.json.outcome, 'merged');
      assert.ok(loop.ghCalls().some((call) => call.method === 'PUT' && call.path?.endsWith('/update-branch')));
    },
  );
});

test('merge leaves a fork branch in place after landing the PR', () => {
  const fork = pull({ head: { ref: 'feature/5-a-change', sha: SHA, repo: { full_name: 'fork/app' } } });
  withRepo(prRoutes({ pr: fork }), (loop) => {
    const result = loop.run('agent-merge.mjs', ['merge', '5']);
    assert.equal(result.status, 0, result.stdout);
    assert.equal(result.json.outcome, 'merged');
    assert.ok(!loop.ghCalls().some((call) => call.method === 'DELETE'));
  });
});
