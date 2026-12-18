import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mergeMethod } from './merge-method.mjs';

const repo = (squash, merge, rebase) => ({
  allow_squash_merge: squash,
  allow_merge_commit: merge,
  allow_rebase_merge: rebase,
});

test('squash is used whenever the repository allows it', () => {
  assert.equal(mergeMethod(repo(true, true, true)), '--squash');
});

test('a repository that only allows merge commits gets a merge commit', () => {
  assert.equal(mergeMethod(repo(false, true, false)), '--merge');
});

test('rebase is used only when it is the one method allowed', () => {
  assert.equal(mergeMethod(repo(false, false, true)), '--rebase');
});

test('a repository that allows no method has no merge method', () => {
  assert.equal(mergeMethod(repo(false, false, false)), undefined);
});
