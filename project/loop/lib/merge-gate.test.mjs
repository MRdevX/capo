import assert from 'node:assert/strict';
import { test } from 'node:test';
import { settle } from './merge-gate.mjs';

const open = { state: 'OPEN', isDraft: false, mergeable: 'MERGEABLE', reviewDecision: null };
const actions = (bucket) => [{ name: 'verify', bucket, workflow: 'Verify' }];
const thirdParty = [{ name: 'bot', bucket: 'pass', workflow: '' }];

function clock() {
  let t = 0;
  return { now: () => t, sleep: async (seconds) => (t += seconds * 1000) };
}

test('a pending Actions check is polled until it passes', async () => {
  const { now, sleep } = clock();
  const answers = [actions('pending'), actions('pending'), actions('pass')];
  const result = await settle({ read: () => open, checksOf: () => answers.shift(), deadline: 600_000, pollSecs: 20, graceSecs: 120, now, sleep });
  assert.equal(result.outcome, 'green');
  assert.equal(now(), 40_000);
});

test('only third-party checks are green once the grace window has passed, not before', async () => {
  const { now, sleep } = clock();
  const result = await settle({ read: () => open, checksOf: () => thirdParty, deadline: 600_000, pollSecs: 20, graceSecs: 120, now, sleep });
  assert.equal(result.outcome, 'green');
  assert.equal(result.gated, false);
  assert.equal(now(), 120_000);
});

test('checks that never settle time out at the deadline', async () => {
  const { now, sleep } = clock();
  const result = await settle({ read: () => open, checksOf: () => actions('pending'), deadline: 60_000, pollSecs: 20, graceSecs: 120, now, sleep });
  assert.equal(result.outcome, 'timeout');
  assert.equal(now(), 60_000);
});

test('a required check the draft skipped is waited for until it passes', async () => {
  const { now, sleep } = clock();
  const answers = [actions('skipping'), actions('pending'), actions('pass')];
  const result = await settle({
    read: () => open,
    checksOf: () => answers.shift(),
    required: ['verify'],
    deadline: 600_000,
    pollSecs: 20,
    graceSecs: 0,
    now,
    sleep,
  });
  assert.equal(result.outcome, 'green');
  assert.equal(now(), 40_000);
});

test('a required check that has not reported keeps an otherwise green PR pending', async () => {
  const { now, sleep } = clock();
  const result = await settle({
    read: () => open,
    checksOf: () => actions('pass'),
    required: ['gate'],
    deadline: 40_000,
    pollSecs: 20,
    graceSecs: 0,
    now,
    sleep,
  });
  assert.equal(result.outcome, 'timeout');
  assert.deepEqual(result.waitingFor, ['gate']);
});
