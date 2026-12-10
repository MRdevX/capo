import assert from 'node:assert/strict';
import { test } from 'node:test';
import { closingKeysIn, mergedKeysIn } from './issue-refs.mjs';

const LINEAR = '[A-Z][A-Z0-9]+-\\d+';
const GITHUB = '#\\d+';

test('closing keywords count with or without a colon, and never across a line break', () => {
  assert.deepEqual(closingKeysIn('- Fixes ABC-12\n- closes: abc-13\nResolves #ABC-14', LINEAR), [
    'ABC-12',
    'ABC-13',
    'ABC-14',
  ]);
  assert.deepEqual(closingKeysIn('- Fixes:\nABC-15 is related', LINEAR), []);
});

test('GitHub closing keywords name issues by number', () => {
  assert.deepEqual(closingKeysIn('- Fixes #12\n- closes: #13\nRelated #14', GITHUB), ['#12', '#13']);
});

test('a loop merge subject ending in (ABC-nn) names the ticket it landed', () => {
  const log = [
    'feat(android): name the slipped step on Today (ABC-650)',
    'fix(api): stop duplicate reminder emails (#1520)',
    'refactor(android): share ApiError (ABC-651)  ',
    'docs: mention (ABC-652) mid-subject',
  ].join('\n');
  assert.deepEqual(mergedKeysIn(log, LINEAR), ['ABC-650', 'ABC-651']);
  assert.deepEqual(mergedKeysIn(log, GITHUB), ['#1520']);
});
