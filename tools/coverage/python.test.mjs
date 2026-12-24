import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { coverageAvailable, listPythonSources, measurePython } from './python.mjs';

const measurer = join(dirname(fileURLToPath(import.meta.url)), 'python.mjs');
const repo = join(dirname(fileURLToPath(import.meta.url)), '../..');
const haveCoverage = coverageAvailable();

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'py-cov-'));
  mkdirSync(join(root, 'shared/scripts'), { recursive: true });
  writeFileSync(
    join(root, 'shared/scripts/child.py'),
    ['def only_in_child():', '    return 1', '', 'def unused():', '    return 2', '', 'if __name__ == "__main__":', '    only_in_child()', ''].join(
      '\n',
    ),
  );
  writeFileSync(
    join(root, 'shared/scripts/entry.py'),
    [
      'import os',
      'import subprocess',
      'import sys',
      '',
      'sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))',
      'from child import only_in_child',
      '',
      'def selftest():',
      '    assert sys.flags.isolated, "measurement keeps python3 -I"',
      '    subprocess.run([sys.executable, os.path.join(os.path.dirname(__file__), "child.py")], check=True, cwd=os.path.dirname(os.path.dirname(__file__)))',
      '    print("ok")',
      '',
      'if __name__ == "__main__":',
      '    selftest() if sys.argv[1:] == ["--selftest"] else only_in_child()',
      '',
    ].join('\n'),
  );
  return root;
}

test('statements below the Python floor fail, and branches below it do not', { skip: !haveCoverage }, () => {
  const root = fixture();
  const sources = ['shared/scripts/entry.py', 'shared/scripts/child.py'];
  const scripts = ['shared/scripts/entry.py'];
  const measured = measurePython({ root, scripts, sources });
  assert.equal(measured.ok, true);
  assert.ok(measured.statements.value < 95);
  const failed = measurePython({ root, scripts, sources, floor: 95, judge: true });
  assert.equal(failed.ok, false);
  assert.match(failed.problems.join('\n'), /python statements .* below the floor 95/);
  const held = measurePython({ root, scripts, sources, floor: 0, judge: true });
  assert.equal(held.ok, true);
  assert.ok(held.branches.value < 100);
});

test('traced self-tests keep -I, count child statements, and do not apply a floor', { skip: !haveCoverage }, () => {
  const root = fixture();
  const result = measurePython({
    root,
    scripts: ['shared/scripts/entry.py'],
    sources: ['shared/scripts/entry.py', 'shared/scripts/child.py'],
  });
  assert.equal(result.ok, true);
  assert.equal(result.skipped, false);
  assert.ok(result.statements.value < 100);
  const child = result.files.get('shared/scripts/child.py');
  assert.ok(child.covered_lines >= 4, 'child process lines are traced');
  assert.ok(child.missing_lines >= 1, 'the unused child branch stays uncovered');
});

test('a self-test that leaves isolated mode fails the measurement', { skip: !haveCoverage }, () => {
  const root = fixture();
  writeFileSync(join(root, 'shared/scripts/entry.py'), 'import sys\nassert not sys.flags.isolated\n');
  const result = measurePython({
    root,
    scripts: ['shared/scripts/entry.py'],
    sources: ['shared/scripts/entry.py', 'shared/scripts/child.py'],
  });
  assert.equal(result.ok, false);
});

test('the measurement command prints statement and branch numbers and exits 0', { skip: !haveCoverage }, () => {
  const ran = spawnSync(process.execPath, [measurer], { encoding: 'utf8', cwd: repo });
  assert.equal(ran.status, 0, ran.stderr || ran.stdout);
  assert.match(ran.stdout, /python collector: \d+\.\d+/);
  assert.match(ran.stdout, /python statements \d+\.\d+% \(\d+\/\d+\) branches \d+\.\d+% \(\d+\/\d+\) floor \d+/);
  assert.match(ran.stdout, /skills\/impact\/scripts\/contract-check\.py statements (?:9\d|100)\.\d+% /);
  assert.match(ran.stdout, /skills\/impact\/scripts\/contract_parsers\.py statements /);
});

test('sources are walked when the root is not a git checkout', () => {
  const root = mkdtempSync(join(tmpdir(), 'py-walk-'));
  mkdirSync(join(root, 'shared/scripts/fixtures'), { recursive: true });
  mkdirSync(join(root, 'skills/impact/scripts'), { recursive: true });
  writeFileSync(join(root, 'shared/scripts/keep.py'), 'x = 1\n');
  writeFileSync(join(root, 'shared/scripts/fixtures/skip.py'), 'x = 1\n');
  writeFileSync(join(root, 'skills/impact/scripts/keep.py'), 'x = 1\n');
  writeFileSync(join(root, 'readme.md'), 'no\n');
  assert.deepEqual(listPythonSources(root), ['shared/scripts/keep.py', 'skills/impact/scripts/keep.py']);
});

test('a tree with no Python sources is skipped', () => {
  const root = mkdtempSync(join(tmpdir(), 'py-none-'));
  const result = measurePython({ root, sources: [] });
  assert.equal(result.ok, true);
  assert.equal(result.skipped, true);
});

test('Python sources with no self-test entry fail the measurement', { skip: !haveCoverage }, () => {
  const root = fixture();
  const result = measurePython({
    root,
    scripts: ['shared/scripts/missing.py'],
    sources: ['shared/scripts/entry.py', 'shared/scripts/child.py'],
  });
  assert.equal(result.ok, false);
});

test('a source file missing from the report fails the measurement', { skip: !haveCoverage }, () => {
  const root = fixture();
  const result = measurePython({
    root,
    scripts: ['shared/scripts/entry.py'],
    sources: ['shared/scripts/entry.py', 'shared/scripts/child.py', 'shared/scripts/ghost.py'],
  });
  assert.equal(result.ok, false);
  assert.ok(result.problems.some((problem) => problem.includes('ghost.py')));
});

test('missing coverage.py fails the measurement command', () => {
  const bin = mkdtempSync(join(tmpdir(), 'py-bin-'));
  writeFileSync(join(bin, 'python3'), '#!/bin/sh\nexit 1\n');
  chmodSync(join(bin, 'python3'), 0o755);
  const ran = spawnSync(process.execPath, [measurer], {
    encoding: 'utf8',
    cwd: repo,
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
  });
  assert.equal(ran.status, 1);
  assert.match(ran.stderr, /python3-coverage/);
});
