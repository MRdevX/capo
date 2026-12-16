import assert from 'node:assert/strict';
import { test } from 'node:test';
import { verdict } from './checks.mjs';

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
