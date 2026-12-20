import assert from 'node:assert/strict';
import { test } from 'node:test';
import { prRef, pullRequestFrom } from './pull-request.mjs';

const pull = (overrides) => ({
  number: 7,
  html_url: 'https://github.com/example/app/pull/7',
  title: 'A change',
  state: 'open',
  merged_at: null,
  draft: false,
  mergeable: true,
  mergeable_state: 'clean',
  head: { ref: 'feature/7-a-change', sha: 'abc123', repo: { full_name: 'example/app' } },
  base: { repo: { full_name: 'example/app' } },
  ...overrides,
});
const review = (login, state) => ({ user: { login }, state });

test('a PR number means this repo, a PR URL keeps its own repo', () => {
  assert.deepEqual(prRef('7'), { repo: null, number: 7 });
  assert.deepEqual(prRef('#7'), { repo: null, number: 7 });
  assert.deepEqual(prRef('https://github.com/example/app/pull/7'), { repo: 'example/app', number: 7 });
  assert.deepEqual(prRef('https://github.com/other/lib/pull/7/checks'), { repo: 'other/lib', number: 7 });
  assert.equal(prRef('feature/7'), null);
});

test('a head branch in a fork, or in a deleted fork, is not in the base repo', () => {
  assert.equal(pullRequestFrom(pull({ head: { ref: 'main', sha: 'x', repo: { full_name: 'someone/app' } } }), []).headInBaseRepo, false);
  assert.equal(pullRequestFrom(pull({ head: { ref: 'main', sha: 'x', repo: null } }), []).headInBaseRepo, false);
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
    headInBaseRepo: true,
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
