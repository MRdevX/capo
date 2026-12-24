import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rankGraph } from './rank.mjs';

const states = {
  backlog: 'Backlog',
  todo: 'Todo',
  inProgress: 'In Progress',
  inReview: 'In Review',
  blocked: 'Blocked',
  shipped: ['Done'],
  dropped: ['Canceled'],
};
const deps = (over = {}) => ({
  states,
  readyLabel: 'agent-ready',
  inEpic: new Set(),
  checkMain: () => ({ onMain: false }),
  hasTraces: () => false,
  issueNumber: (id) => Number(id.split('-')[1]),
  ...over,
});

test('a ticket waits for an unmerged blocker and is claimable once the blocker is in the epic branch', () => {
  const graph = {
    epicBranch: 'epic/x',
    issues: [
      { id: 'ABC-1', status: 'In Review' },
      { id: 'ABC-2', status: 'Todo', blockedBy: ['ABC-3'] },
      { id: 'ABC-3', status: 'Todo' },
    ],
  };
  const before = rankGraph(graph, deps());
  assert.deepEqual(before.claimable.map((t) => t.id), ['ABC-3']);
  assert.deepEqual(before.waiting, [{ id: 'ABC-2', reason: 'ABC-3 not merged' }]);

  const after = rankGraph(graph, deps({ inEpic: new Set(['ABC-3']) }));
  assert.deepEqual(after.claimable.map((t) => t.id), ['ABC-2']);
  assert.deepEqual(after.merged, [{ id: 'ABC-3', status: 'Todo' }]);
});

test('an in-progress ticket claimed by me with no traces is stale after six hours; otherwise it waits', () => {
  const started = new Date(Date.now() - 7 * 3_600_000).toISOString();
  const recent = new Date(Date.now() - 1 * 3_600_000).toISOString();
  const stale = rankGraph(
    { me: 'me', issues: [{ id: 'ABC-1', status: 'In Progress', assignee: 'me', startedAt: started }] },
    deps(),
  );
  assert.equal(stale.stale[0].id, 'ABC-1');
  assert.match(stale.stale[0].reason, /claimed 7h ago/);
  assert.deepEqual(stale.claimable, []);

  const traced = rankGraph(
    { me: 'me', issues: [{ id: 'ABC-1', status: 'In Progress', assignee: 'me', startedAt: started }] },
    deps({ hasTraces: () => true }),
  );
  assert.deepEqual(traced.waiting, [{ id: 'ABC-1', reason: 'in progress' }]);

  const other = rankGraph(
    { me: 'me', issues: [{ id: 'ABC-2', status: 'In Progress', assignee: 'you', startedAt: started }] },
    deps(),
  );
  assert.deepEqual(other.waiting, [{ id: 'ABC-2', reason: 'in progress' }]);

  const fresh = rankGraph(
    { me: 'me', issues: [{ id: 'ABC-3', status: 'In Progress', assignee: 'me', startedAt: recent }] },
    deps(),
  );
  assert.deepEqual(fresh.waiting, [{ id: 'ABC-3', reason: 'in progress' }]);
});

test('project mode waits on a person\'s block and on an assigned ticket; a loop park stays claimable', () => {
  const graph = {
    issues: [
      { id: 'ABC-1', status: 'Blocked', lastCommentByLoop: false },
      { id: 'ABC-2', status: 'Blocked', lastCommentByLoop: true, title: 'parked' },
      { id: 'ABC-3', status: 'Todo', assignee: 'you' },
      { id: 'ABC-4', status: 'Canceled' },
      { id: 'ABC-5', status: 'Done' },
    ],
  };
  const result = rankGraph(graph, deps());
  assert.deepEqual(result.waiting, [
    { id: 'ABC-1', reason: 'blocked by a person' },
    { id: 'ABC-3', reason: 'Todo, assigned' },
  ]);
  assert.deepEqual(
    result.claimable.map((issue) => [issue.id, issue.parked]),
    [['ABC-2', true]],
  );
});

test('a blocker already on main, or dropped, unblocks the ticket', () => {
  const graph = {
    issues: [
      { id: 'ABC-1', status: 'Todo', blockedBy: ['ABC-9'] },
      { id: 'ABC-2', status: 'Todo', blockedBy: ['ABC-8'] },
      { id: 'ABC-8', status: 'Canceled' },
    ],
  };
  const result = rankGraph(
    graph,
    deps({
      checkMain: (id) => (id === 'ABC-9' ? { onMain: true, via: 'origin/main' } : { onMain: false }),
    }),
  );
  assert.deepEqual(
    result.claimable.map((issue) => issue.id),
    ['ABC-1', 'ABC-2'],
  );
  assert.match(result.claimable[0].blockers[0], /ABC-9 on main/);
  assert.match(result.claimable[1].blockers[0], /ABC-8 Canceled/);
});

test('claimable tickets sort by priority, then the given order, then number; no priority goes last', () => {
  const graph = {
    order: ['ABC-9', 'ABC-4'],
    issues: [
      { id: 'ABC-4', status: 'Todo', priority: 2 },
      { id: 'ABC-9', status: 'Todo', priority: 2 },
      { id: 'ABC-7', status: 'Todo', priority: 0 },
      { id: 'ABC-8', status: 'Todo', priority: 1 },
    ],
  };
  assert.deepEqual(rankGraph(graph, deps()).claimable.map((t) => t.id), ['ABC-8', 'ABC-9', 'ABC-4', 'ABC-7']);
});
