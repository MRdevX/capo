import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { loopConfig, parseLoopConfig } from './config.mjs';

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

test('a ticket-loop.json that is not JSON names the file', () => {
  const root = mkdtempSync(join(tmpdir(), 'loop-config-'));
  try {
    mkdirSync(join(root, 'docs', 'agent'), { recursive: true });
    writeFileSync(join(root, 'docs', 'agent', 'ticket-loop.json'), '{ "tracker": ');
    assert.throws(() => loopConfig(root), /docs\/agent\/ticket-loop\.json is not valid JSON/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
