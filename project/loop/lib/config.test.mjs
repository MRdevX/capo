import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseLoopConfig } from './config.mjs';

test('a single tracker config keeps working', () => {
  const config = parseLoopConfig({ tracker: 'linear', team: 'ABC' });
  assert.deepEqual(config.trackers, ['linear']);
  assert.equal(config.default, 'linear');
  assert.equal(config.team, 'ABC');
  assert.ok(config.id.exact.test('ABC-12'));
  assert.ok(!config.id.exact.test('#12'));
});

test('two trackers accept both id shapes and say which one an id is', () => {
  const config = parseLoopConfig({ trackers: { linear: { team: 'ABC' }, github: {} }, default: 'github' });
  assert.ok(config.id.exact.test('ABC-12'));
  assert.ok(config.id.exact.test('#12'));
  assert.equal(config.id.trackerOf('ABC-12'), 'linear');
  assert.equal(config.id.trackerOf('#12'), 'github');
  assert.equal(config.id.trackerOf('nope'), null);
  assert.ok(config.id.isDirName('gh-12'));
  assert.ok(config.id.isDirName('ABC-12'));
  assert.equal(config.id.example, 'ABC-12 or #12');
});

test('a default outside the enabled trackers is refused', () => {
  assert.throws(() => parseLoopConfig({ trackers: { github: {} }, default: 'linear' }), /default/);
});

test('linear without a team is refused', () => {
  assert.throws(() => parseLoopConfig({ trackers: { linear: {}, github: {} } }), /team/);
});

test('requiredChecks must be a list of names', () => {
  assert.deepEqual(parseLoopConfig({ tracker: 'github', requiredChecks: ['gate'] }).requiredChecks, ['gate']);
  assert.throws(() => parseLoopConfig({ tracker: 'github', requiredChecks: 'gate' }), /requiredChecks/);
});
