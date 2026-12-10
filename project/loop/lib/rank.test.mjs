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
