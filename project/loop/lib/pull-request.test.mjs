import assert from 'node:assert/strict';
import { test } from 'node:test';
import { prNumber, pullRequestFrom } from './pull-request.mjs';

const pull = (overrides) => ({
  number: 7,
  html_url: 'https://github.com/example/app/pull/7',
  title: 'A change',
  state: 'open',
  merged_at: null,
  draft: false,
  mergeable: true,
  mergeable_state: 'clean',
  head: { ref: 'feature/7-a-change', sha: 'abc123' },
  ...overrides,
});
const review = (login, state) => ({ user: { login }, state });

test('a PR is named by number, #number or URL', () => {
  assert.equal(prNumber('7'), 7);
  assert.equal(prNumber('#7'), 7);
  assert.equal(prNumber('https://github.com/example/app/pull/7'), 7);
  assert.equal(prNumber('https://github.com/example/app/pull/7/checks'), 7);
  assert.equal(prNumber('feature/7'), null);
});

test('REST fields map to the gh pr view shape', () => {
  assert.deepEqual(pullRequestFrom(pull(), []), {
    number: 7,
    url: 'https://github.com/example/app/pull/7',
    title: 'A change',
    state: 'OPEN',
    isDraft: false,
    mergeable: 'MERGEABLE',
    mergeStateStatus: 'CLEAN',
    reviewDecision: null,
    headRefName: 'feature/7-a-change',
    headRefOid: 'abc123',
  });
});

test('merged, closed, conflicting, behind and not yet computed read as gh pr view says them', () => {
  assert.equal(pullRequestFrom(pull({ state: 'closed', merged_at: '2026-01-01T00:00:00Z' }), []).state, 'MERGED');
  assert.equal(pullRequestFrom(pull({ state: 'closed' }), []).state, 'CLOSED');
  assert.equal(pullRequestFrom(pull({ mergeable: false, mergeable_state: 'dirty' }), []).mergeable, 'CONFLICTING');
  assert.equal(pullRequestFrom(pull({ mergeable_state: 'behind' }), []).mergeStateStatus, 'BEHIND');
  assert.equal(pullRequestFrom(pull({ mergeable: null, mergeable_state: 'unknown' }), []).mergeable, 'UNKNOWN');
});

test('a change request counts until the same reviewer approves or it is dismissed', () => {
  assert.equal(pullRequestFrom(pull(), [review('a', 'CHANGES_REQUESTED')]).reviewDecision, 'CHANGES_REQUESTED');
  assert.equal(pullRequestFrom(pull(), [review('a', 'CHANGES_REQUESTED'), review('a', 'COMMENTED')]).reviewDecision, 'CHANGES_REQUESTED');
  assert.equal(pullRequestFrom(pull(), [review('a', 'CHANGES_REQUESTED'), review('a', 'APPROVED')]).reviewDecision, null);
  assert.equal(pullRequestFrom(pull(), [review('a', 'CHANGES_REQUESTED'), review('a', 'DISMISSED')]).reviewDecision, null);
  assert.equal(pullRequestFrom(pull(), [review('a', 'APPROVED'), review('b', 'CHANGES_REQUESTED')]).reviewDecision, 'CHANGES_REQUESTED');
});
