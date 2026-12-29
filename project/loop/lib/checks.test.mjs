import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checksFrom, epicChecks, verdict } from './checks.mjs';

const check = (name, bucket) => ({ name, bucket, workflow: 'Gate' });

test('a required check that has not reported keeps the PR pending', () => {
  const result = verdict([check('lint', 'pass')], ['gate']);
  assert.equal(result.state, 'pending');
  assert.deepEqual(result.waitingFor, ['gate']);
});

test('a required check that was skipped is not a pass', () => {
  assert.equal(verdict([check('gate', 'skipping')], ['gate']).state, 'pending');
});

test('the PR is green once every required check has passed', () => {
  assert.equal(verdict([check('gate', 'pass'), check('ios', 'skipping')], ['gate']).state, 'green');
});

test('a failing or cancelled check is red whatever is required', () => {
  assert.equal(verdict([check('gate', 'fail')], ['gate']).state, 'red');
  assert.equal(verdict([check('node', 'cancel')], []).state, 'red');
});

test('without required checks a PR with no checks is green', () => {
  assert.equal(verdict([], []).state, 'green');
});

const run = (name, status, conclusion, suite) => ({ name, status, conclusion, html_url: `https://ci/${name}`, check_suite: { id: suite } });

test('REST check runs and statuses map to the buckets gh pr checks gives', () => {
  const checks = checksFrom(
    [
      run('gate', 'completed', 'success', 1),
      run('lint', 'completed', 'failure', 1),
      run('ios', 'completed', 'skipped', 2),
      run('e2e', 'in_progress', null, 1),
      run('old', 'completed', 'cancelled', 1),
      run('boot', 'completed', 'startup_failure', 1),
      run('bot', 'completed', 'neutral', 9),
    ],
    [{ check_suite_id: 1, name: 'Verify' }, { check_suite_id: 2, name: 'Mobile' }],
    [{ context: 'deploy/preview', state: 'pending', target_url: 'https://preview' }],
  );
  assert.deepEqual(
    checks.map((check) => [check.name, check.bucket, check.workflow]),
    [
      ['gate', 'pass', 'Verify'],
      ['lint', 'fail', 'Verify'],
      ['ios', 'skipping', 'Mobile'],
      ['e2e', 'pending', 'Verify'],
      ['old', 'cancel', 'Verify'],
      ['boot', 'fail', 'Verify'],
      ['bot', 'skipping', ''],
      ['deploy/preview', 'pending', ''],
    ],
  );
  assert.equal(checks[0].link, 'https://ci/gate');
});

test('a run started again on the same commit replaces the skipped or cancelled one before it', () => {
  const gate = (id, conclusion, suite) => ({ ...run('gate', 'completed', conclusion, suite), id });
  const workflows = [
    { check_suite_id: 1, name: 'Gate', event: 'pull_request' },
    { check_suite_id: 2, name: 'Gate', event: 'pull_request' },
    { check_suite_id: 3, name: 'Gate', event: 'push' },
  ];
  const state = (...runs) => verdict(checksFrom(runs, workflows, []), ['gate']).state;
  assert.equal(state(gate(20, 'success', 2), gate(10, 'cancelled', 1)), 'green');
  assert.equal(state(gate(10, 'skipped', 1), gate(20, 'failure', 2)), 'red');
  assert.equal(state(gate(10, 'success', 1), gate(20, 'skipped', 2)), 'pending');
  assert.equal(state(gate(10, 'failure', 3), gate(20, 'success', 2)), 'red');
});

test('a check run from no workflow has no workflow name, so it never counts as a gate', () => {
  assert.equal(checksFrom([run('codesmith', 'completed', 'success', 5)], [], [])[0].workflow, '');
});

test('only a failed check is work for the epic loop; cancelled and unreported ones wait', () => {
  const failed = { ...check('ci', 'fail'), link: 'https://ci/1' };
  assert.deepEqual(epicChecks([failed, check('lint', 'pending')], ['gate']), { state: 'red', failing: [{ name: 'ci', link: 'https://ci/1' }] });
  assert.equal(epicChecks([check('gate', 'cancel')], ['gate']).state, 'pending');
  assert.equal(epicChecks([check('lint', 'pass')], ['gate']).state, 'pending');
  assert.deepEqual(epicChecks([check('gate', 'pass')], ['gate']), { state: 'green', failing: [] });
});
