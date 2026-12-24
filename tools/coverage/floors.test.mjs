import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  AREAS,
  PYTHON,
  areaOf,
  areaStats,
  baseFloors,
  fillReport,
  floorProblems,
  hasExecutableLines,
  inScope,
  judge,
  listInScope,
  mergeBase,
  newSources,
  percent,
  pythonProblems,
  raisedFloors,
  reachableFloor,
  readFloors,
  renamedTargets,
  writeFloors,
} from './floors.mjs';

const git = (cwd, ...args) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], {
    cwd,
    encoding: 'utf8',
  }).trim();

function repo() {
  const root = mkdtempSync(join(tmpdir(), 'floors-'));
  git(root, 'init', '-q', '-b', 'main');
  mkdirSync(join(root, 'tools/coverage'), { recursive: true });
  mkdirSync(join(root, 'shared'), { recursive: true });
  mkdirSync(join(root, 'project/loop/lib'), { recursive: true });
  mkdirSync(join(root, 'project/loop/fixtures'), { recursive: true });
  mkdirSync(join(root, 'project/templates'), { recursive: true });
  writeFileSync(join(root, 'tools/keep.mjs'), 'export const keep = 1;\n');
  writeFileSync(join(root, 'tools/keep.test.mjs'), 'export const test = 1;\n');
  writeFileSync(join(root, 'shared/lib.mjs'), 'export const lib = 1;\n');
  writeFileSync(join(root, 'project/loop/lib/cli.mjs'), 'export const cli = 1;\n');
  writeFileSync(join(root, 'project/loop/fixtures/fake.mjs'), 'export const fake = 1;\n');
  writeFileSync(join(root, 'project/templates/house-rules-wrapper.mjs'), 'export const wrap = 1;\n');
  writeFileSync(join(root, 'project/templates/other.mjs'), 'export const other = 1;\n');
  writeFloors(root, { 'tools/': 10, 'shared/': 10, 'project/loop/': 10, 'project/templates/house-rules-wrapper.mjs': 10, python: 10 });
  git(root, 'add', '.');
  git(root, 'commit', '-qm', 'init');
  return root;
}

function hits(covered, total) {
  const lines = new Map();
  for (let i = 1; i <= total; i += 1) lines.set(i, i <= covered);
  return { lines, branches: new Map([['0:1', covered > 0]]) };
}

test('scope keeps production mjs in the four areas and drops tests and fixtures', () => {
  assert.equal(inScope('tools/keep.mjs'), true);
  assert.equal(inScope('tools/keep.test.mjs'), false);
  assert.equal(inScope('project/loop/fixtures/fake.mjs'), false);
  assert.equal(inScope('project/templates/other.mjs'), false);
  assert.equal(inScope('shared/scripts/md2adf.py'), false);
  assert.equal(areaOf('project/loop/lib/cli.mjs'), 'project/loop/');
  assert.equal(areaOf('README.md'), null);
  assert.equal(reachableFloor(96.31), 95);
  assert.equal(reachableFloor(84.51), 84);
});

test('listInScope reads the four areas from a checkout and from a plain folder', () => {
  const root = repo();
  assert.deepEqual(listInScope(root), [
    'project/loop/lib/cli.mjs',
    'project/templates/house-rules-wrapper.mjs',
    'shared/lib.mjs',
    'tools/keep.mjs',
  ]);
  const plain = mkdtempSync(join(tmpdir(), 'floors-plain-'));
  mkdirSync(join(plain, 'tools'), { recursive: true });
  mkdirSync(join(plain, 'project/templates'), { recursive: true });
  writeFileSync(join(plain, 'tools/only.mjs'), 'export const n = 1;\n');
  writeFileSync(join(plain, 'project/templates/house-rules-wrapper.mjs'), 'export const wrap = 1;\n');
  assert.deepEqual(listInScope(plain), ['project/templates/house-rules-wrapper.mjs', 'tools/only.mjs']);
});

test('a floor only goes up, stays a whole percent, and names every area', () => {
  const floors = { 'tools/': 95, 'shared/': 95, 'project/loop/': 84, 'project/templates/house-rules-wrapper.mjs': 0, python: 92 };
  assert.deepEqual(floorProblems(floors, { 'project/loop/': 84, python: 92 }), []);
  assert.match(floorProblems({ ...floors, 'project/loop/': 80 }, { 'project/loop/': 84 }).join('\n'), /lowered from 84 to 80/);
  assert.match(floorProblems({ ...floors, python: 90 }, { python: 92 }).join('\n'), /python: lowered from 92 to 90/);
  assert.match(floorProblems({ ...floors, 'tools/': 96 }, {}).join('\n'), /not a whole number from 0 to 95/);
  assert.match(floorProblems({ 'tools/': 95 }, {}).join('\n'), /has no floor/);
  assert.match(floorProblems({ ...floors, extra: 1 }, {}).join('\n'), /not a coverage area/);
  assert.deepEqual(floorProblems(null, {}), ['missing floors file']);
});

test('Python statements fail below the floor and branches do not', () => {
  const measured = { skipped: false, statements: { value: 91.5 }, branches: { value: 10 } };
  assert.deepEqual(pythonProblems(measured, 92), ['python statements 91.50% are below the floor 92']);
  assert.deepEqual(pythonProblems({ skipped: false, statements: { value: 92.88 }, branches: { value: 10 } }, 92), []);
  assert.deepEqual(pythonProblems({ skipped: true, statements: { value: 0 } }, 92), []);
  assert.equal(PYTHON, 'python');
});

test('raise writes the reachable floor and never lowers a committed value', () => {
  const stats = [
    { id: 'tools/', lines: { value: 96.3 } },
    { id: 'shared/', lines: { value: 90.1 } },
    { id: 'project/loop/', lines: { value: 85.9 } },
    { id: 'project/templates/house-rules-wrapper.mjs', lines: { value: 100 } },
  ];
  const next = raisedFloors(
    { 'tools/': 95, 'shared/': 95, 'project/loop/': 84, 'project/templates/house-rules-wrapper.mjs': 0, python: 92 },
    stats,
  );
  assert.equal(next['tools/'], 95);
  assert.equal(next['shared/'], 95);
  assert.equal(next['project/loop/'], 85);
  assert.equal(next['project/templates/house-rules-wrapper.mjs'], 95);
  const onlyLoop = raisedFloors(next, stats, ['project/loop/']);
  assert.equal(onlyLoop['project/loop/'], 85);
  const withPython = raisedFloors(next, [...stats, { id: 'python', lines: { value: 93.2 } }]);
  assert.equal(withPython.python, 93);
});

test('the judge fails a drop, a thin new file, and a missing file, and still reports branches', () => {
  const root = repo();
  const sources = listInScope(root);
  const report = new Map(sources.map((path) => [path, hits(10, 10)]));
  report.set('project/loop/lib/cli.mjs', hits(8, 10));
  const floors = { 'tools/': 95, 'shared/': 95, 'project/loop/': 84, 'project/templates/house-rules-wrapper.mjs': 95 };
  const dropped = judge({ report, floors, sources, added: [], root });
  assert.equal(dropped.ok, false);
  assert.match(dropped.problems.join('\n'), /project\/loop\/ lines 80.00% are below the floor 84/);
  assert.equal(dropped.stats.find((area) => area.id === 'project/loop/').branches.total > 0, true);

  report.set('project/loop/lib/cli.mjs', hits(10, 10));
  writeFileSync(join(root, 'tools/fresh.mjs'), 'export const fresh = 1;\nconsole.log(fresh);\n');
  const withNew = [...sources, 'tools/fresh.mjs'];
  report.set('tools/fresh.mjs', hits(1, 2));
  const thin = judge({ report, floors, sources: withNew, added: ['tools/fresh.mjs'], root });
  assert.match(thin.problems.join('\n'), /tools\/fresh.mjs is new and covers 50.00%/);

  report.delete('shared/lib.mjs');
  const missing = judge({ report, floors, sources, added: [], root });
  assert.match(missing.problems.join('\n'), /shared\/lib.mjs is missing/);
});

test('a new file with no executable lines passes, and a raise is offered without failing', () => {
  const root = repo();
  writeFileSync(join(root, 'tools/blank.mjs'), '#!/usr/bin/env node\n// only a comment\n');
  const sources = listInScope(root);
  const report = fillReport(new Map(sources.filter((path) => path !== 'tools/blank.mjs').map((path) => [path, hits(10, 10)])), root, sources);
  report.set('tools/blank.mjs', hits(0, 2));
  const floors = { 'tools/': 10, 'shared/': 10, 'project/loop/': 10, 'project/templates/house-rules-wrapper.mjs': 10 };
  const result = judge({ report, floors, sources, added: ['tools/blank.mjs'], root });
  assert.equal(result.ok, true);
  assert.equal(hasExecutableLines('#!/usr/bin/env node\n// only a comment\n'), false);
  assert.equal(result.raises.some((item) => item.id === 'shared/' && item.to === 95), true);
});

test('git helpers read the merge base, base floors, and a half-alike rename', () => {
  const root = repo();
  const first = mergeBase(root, 'main');
  assert.equal(baseFloors(root, first)['tools/'], 10);
  assert.deepEqual(baseFloors(root, 'missing', 'nope.json'), {});
  writeFileSync(
    join(root, 'tools/moved.mjs'),
    'export const keep = 1;\nexport const extra = 2;\nexport const more = 3;\nexport const last = 4;\n',
  );
  git(root, 'mv', 'tools/keep.mjs', 'tools/old.mjs');
  writeFileSync(join(root, 'tools/old.mjs'), 'export const keep = 1;\nexport const extra = 2;\n');
  git(root, 'add', '.');
  git(root, 'commit', '-qm', 'rename');
  const renamed = renamedTargets(root, first);
  assert.equal(renamed.has('tools/old.mjs') || newSources(root, first, listInScope(root)).includes('tools/moved.mjs'), true);
  assert.equal(readFloors(root)['tools/'], 10);
  assert.equal(percent([]).value, 100);
  assert.equal(areaStats(new Map(), []).length, AREAS.length);
  assert.equal(renamedTargets(root, 'missing').size, 0);
  assert.deepEqual(newSources(root, 'missing', ['tools/keep.mjs']), ['tools/keep.mjs']);
});
