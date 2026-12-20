import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loopRepo } from './fixtures/loop-repo.mjs';

const BOTH = { trackers: { linear: { team: 'ABC' }, github: {} }, default: 'github' };

function withTracker(check) {
  const loop = loopRepo(BOTH);
  try {
    check(loop);
  } finally {
    loop.cleanup();
  }
}

test('whoami asks every enabled tracker and exits 3 when one has no credentials', () => {
  withTracker((loop) => {
    loop.routes({
      'auth status': { body: '' },
      'GET user': { body: { login: 'me' } },
      'GET repos/{owner}/{repo}': { body: { full_name: 'example/app' } },
    });
    const result = loop.run('tracker.mjs', ['whoami']);
    assert.equal(result.status, 3);
    assert.equal(result.json.trackers.github.me, 'me');
    assert.equal(result.json.trackers.github.repo, 'example/app');
    assert.equal(result.json.trackers.linear.status, 3);
  });
});

test('create refuses a tracker the project does not enable', () => {
  withTracker((loop) => {
    const result = loop.run('tracker.mjs', ['create', '--tracker', 'jira', '--title', 't']);
    assert.equal(result.status, 1);
    assert.match(result.json.error, /--tracker must be one of linear, github/);
  });
});

test('a blocker from the other tracker is refused before anything is written', () => {
  withTracker((loop) => {
    const result = loop.run('tracker.mjs', ['update', '#5', '--blocked-by', 'ABC-1']);
    assert.equal(result.status, 1);
    assert.match(result.json.error, /same tracker/);
    assert.deepEqual(loop.ghCalls(), []);
  });
});
