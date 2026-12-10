import assert from 'node:assert/strict';
import { test } from 'node:test';
import { descendants } from './tree.mjs';

const children = {
  epic: ['story', 'task'],
  story: ['sub-a', 'sub-b'],
  task: [],
  'sub-a': [],
  'sub-b': ['sub-a'],
};
const walk = (roots) =>
  descendants(roots, {
    childrenOf: async (id) => children[id],
    hasChildren: (id) => children[id].length > 0,
    key: (id) => id,
  });

test('an epic lists its stories and every subtask below them', async () => {
  assert.deepEqual(await walk(children.epic), ['story', 'task', 'sub-a', 'sub-b']);
});

test('an issue reachable twice is listed once', async () => {
  const found = await walk(children.epic);
  assert.equal(found.filter((id) => id === 'sub-a').length, 1);
});
