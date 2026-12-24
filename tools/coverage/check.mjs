#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import {
  AREAS,
  FLOORED,
  PYTHON,
  RAISE_COMMAND,
  baseFloors,
  fillReport,
  floorProblems,
  judge,
  listInScope,
  mergeBase,
  newSources,
  raisedFloors,
  reachableFloor,
  readFloors,
  writeFloors,
} from './floors.mjs';
import { measurePython } from './python.mjs';
import { readCoverage } from './v8.mjs';

const repo = dirname(dirname(dirname(fileURLToPath(import.meta.url))));

function printArea(area, floor) {
  const lines = `${area.lines.value.toFixed(2)}% (${area.lines.covered}/${area.lines.total})`;
  const branches = area.branches.total ? `${area.branches.value.toFixed(2)}%` : 'n/a';
  const held = floor === undefined ? 'no floor' : `floor ${floor}`;
  console.log(`${area.id} lines ${lines} branches ${branches} ${held}`);
}

function runSuite(root, coverageDir) {
  const env = { ...process.env, NODE_V8_COVERAGE: coverageDir };
  delete env.NODE_TEST_CONTEXT;
  const result = spawnSync('npm', ['test'], {
    cwd: root,
    encoding: 'utf8',
    stdio: 'inherit',
    env,
  });
  return result.status ?? 1;
}

export function checkCoverage({
  root = repo,
  base = 'origin/main',
  coverageDir,
  raise = false,
  measure = false,
  areas = AREAS,
  run = !coverageDir,
} = {}) {
  const problems = [];
  let dir = coverageDir;
  let owned = false;
  if (run) {
    dir = mkdtempSync(join(tmpdir(), 'capo-coverage-'));
    owned = true;
    const status = runSuite(root, dir);
    if (status !== 0) {
      if (owned) rmSync(dir, { recursive: true, force: true });
      console.error('javascript: the suite failed');
      return false;
    }
  }

  const report = dir ? readCoverage(dir, root) : null;
  if (owned) rmSync(dir, { recursive: true, force: true });
  if (!report) {
    console.error('javascript: the suite ran and produced no coverage result');
    return false;
  }

  const sources = listInScope(root);
  const filled = fillReport(report, root, sources);
  let commit;
  try {
    commit = mergeBase(root, base);
  } catch {
    problems.push(`cannot find the merge base with ${base}; checkout needs history back to main`);
  }

  const floors = readFloors(root);
  const previous = commit ? baseFloors(root, commit) : {};
  if (!measure) problems.push(...floorProblems(floors, previous));

  const added = commit ? newSources(root, commit, sources) : [];
  const judged = judge({ report: filled, floors: floors ?? {}, sources, added, root });
  if (!measure) problems.push(...judged.problems);

  const gitleaks = spawnSync('gitleaks', ['version'], { encoding: 'utf8' }).status === 0 ? 'present' : 'absent';
  console.log(`javascript: checked`);
  console.log(`optional tools: gitleaks ${gitleaks}`);
  for (const area of judged.stats) printArea(area, floors?.[area.id]);

  let python;
  if (run) {
    python = measurePython({ root, floor: floors?.[PYTHON], judge: !measure });
    if (!python.ok) problems.push(...python.problems);
  }

  const raises = [...judged.raises];
  if (
    python?.ok &&
    !python.skipped &&
    Number.isInteger(floors?.[PYTHON]) &&
    reachableFloor(python.statements.value) > floors[PYTHON]
  ) {
    raises.push({ id: PYTHON, to: reachableFloor(python.statements.value) });
  }

  if (raise) {
    if (problems.length || !floors) {
      console.error('raise refused: the current floors do not pass');
    } else {
      const stats = [...judged.stats];
      if (python?.ok && !python.skipped) stats.push({ id: PYTHON, lines: python.statements });
      const names = areas === AREAS ? FLOORED : areas;
      const next = raisedFloors(floors, stats, names);
      writeFloors(root, next);
      for (const id of FLOORED) {
        if (next[id] !== floors[id]) console.log(`raised ${id} from ${floors[id]} to ${next[id]}`);
      }
    }
  } else if (raises.length && !problems.length) {
    for (const item of raises) console.log(`${item.id} can rise to ${item.to}`);
    console.log(RAISE_COMMAND);
  }

  for (const problem of problems) console.error(problem);
  if (measure) return problems.length === 0;
  return problems.length === 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      base: { type: 'string', default: 'origin/main' },
      root: { type: 'string' },
      'coverage-dir': { type: 'string' },
      raise: { type: 'boolean', default: false },
      measure: { type: 'boolean', default: false },
    },
  });
  const ok = checkCoverage({
    root: resolve(values.root ?? repo),
    base: values.base,
    coverageDir: values['coverage-dir'],
    raise: values.raise,
    measure: values.measure,
    areas: positionals.length ? positionals : AREAS,
    run: !values['coverage-dir'],
  });
  process.exit(ok ? 0 : 1);
}
