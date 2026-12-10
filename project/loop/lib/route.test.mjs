import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseLoopConfig } from './config.mjs';
import { route } from './route.mjs';

const both = parseLoopConfig({ trackers: { linear: { team: 'ABC' }, github: {} }, default: 'github' });
const linearOnly = parseLoopConfig({ tracker: 'linear', team: 'ABC' });

test('an id goes to the tracker its shape belongs to', () => {
  assert.deepEqual(route(both, ['issue', 'ABC-12']).trackers, ['linear']);
  assert.deepEqual(route(both, ['update', '#12', '--state', 'Todo']).trackers, ['github']);
});

test('a Linear project name graphs on Linear, a GitHub epic on GitHub', () => {
  assert.deepEqual(route(both, ['graph', 'Plan chapters']).trackers, ['linear']);
  assert.deepEqual(route(both, ['graph', '#40', '--order', '#41,#42']).trackers, ['github']);
});

test('whoami and queue ask every enabled tracker', () => {
  assert.deepEqual(route(both, ['queue']).trackers, ['linear', 'github']);
  assert.deepEqual(route(linearOnly, ['whoami']).trackers, ['linear']);
});

test('create follows --tracker, then the parent, then the default', () => {
  const explicit = route(both, ['create', '--tracker', 'linear', '--title', 'T']);
  assert.deepEqual(explicit.trackers, ['linear']);
  assert.deepEqual(explicit.argv, ['--title', 'T']);
  assert.deepEqual(route(both, ['create', '--parent', 'ABC-3', '--title', 'T']).trackers, ['linear']);
  assert.deepEqual(route(both, ['create', '--title', 'T']).trackers, ['github']);
});

test('a parent or blocker in the other tracker is refused', () => {
  assert.match(route(both, ['create', '--tracker', 'github', '--parent', 'ABC-1']).error, /same tracker/);
  assert.match(route(both, ['update', '#5', '--blocked-by', 'ABC-2']).error, /same tracker/);
});

test('an id this project does not track is refused', () => {
  assert.match(route(linearOnly, ['issue', '#12']).error, /Not an issue id/);
});
