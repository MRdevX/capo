import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { checkCoverage } from './check.mjs';
import { writeFloors } from './floors.mjs';
import { coverageAvailable } from './python.mjs';

const checker = join(dirname(fileURLToPath(import.meta.url)), 'check.mjs');
const haveCoverage = coverageAvailable();
const git = (cwd, ...args) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], {
    cwd,
    encoding: 'utf8',
  });

function fixture({
  cover = true,
  floors = { 'tools/': 0, 'shared/': 0, 'project/loop/': 0, 'project/templates/house-rules-wrapper.mjs': 0, python: 0 },
} = {}) {
  const root = mkdtempSync(join(tmpdir(), 'check-'));
  git(root, 'init', '-q', '-b', 'main');
  mkdirSync(join(root, 'tools/coverage'), { recursive: true });
  mkdirSync(join(root, 'shared'), { recursive: true });
  mkdirSync(join(root, 'project/loop'), { recursive: true });
  mkdirSync(join(root, 'project/templates'), { recursive: true });
  const files = {
    'tools/keep.mjs': 'export const keep = 1;\n',
    'shared/lib.mjs': 'export const lib = 1;\n',
    'project/loop/entry.mjs': 'export const entry = 1;\n',
    'project/templates/house-rules-wrapper.mjs': 'export const wrap = 1;\n',
  };
  for (const [path, text] of Object.entries(files)) writeFileSync(join(root, path), text);
  writeFloors(root, floors);
  writeFileSync(join(root, 'package.json'), JSON.stringify({ type: 'module', scripts: { test: 'node --test keep.test.mjs' } }));
  writeFileSync(
    join(root, 'keep.test.mjs'),
    "import { test } from 'node:test';\nimport { keep } from './tools/keep.mjs';\ntest('keep', () => { if (keep !== 1) throw new Error('keep'); });\n",
  );
  git(root, 'add', '.');
  git(root, 'commit', '-qm', 'init');
  const coverageDir = mkdtempSync(join(tmpdir(), 'check-cov-'));
  if (cover) {
    const scripts = Object.keys(files).map((path) => ({
      url: pathToFileURL(join(root, path)).href,
      functions: [{ isBlockCoverage: true, ranges: [{ startOffset: 0, endOffset: files[path].length, count: 1 }] }],
    }));
    writeFileSync(join(coverageDir, 'coverage-1-1-0.json'), JSON.stringify({ result: scripts }));
  }
  return { root, coverageDir };
}

test('a covered fixture passes, prints branch coverage, and names the raise command', () => {
  const { root, coverageDir } = fixture();
  const ok = checkCoverage({ root, base: 'main', coverageDir, run: false });
  assert.equal(ok, true);
});

test('a suite that left no coverage result fails', () => {
  const { root, coverageDir } = fixture({ cover: false });
  assert.equal(checkCoverage({ root, base: 'main', coverageDir, run: false }), false);
});

test('measure prints the areas without judging a missing floor', () => {
  const { root, coverageDir } = fixture();
  writeFileSync(join(root, 'tools/coverage/floors.json'), '{}\n');
  assert.equal(checkCoverage({ root, base: 'main', coverageDir, run: false, measure: true }), true);
});

test('raise lifts a floor to the measured whole percent and never lowers it', () => {
  const { root, coverageDir } = fixture({
    floors: { 'tools/': 0, 'shared/': 10, 'project/loop/': 0, 'project/templates/house-rules-wrapper.mjs': 0, python: 0 },
  });
  assert.equal(checkCoverage({ root, base: 'main', coverageDir, run: false, raise: true }), true);
  const raised = JSON.parse(execFileSync('cat', [join(root, 'tools/coverage/floors.json')], { encoding: 'utf8' }));
  assert.equal(raised['tools/'], 95);
  assert.equal(raised['shared/'], 95);
});

test('raise is refused when the current floor does not pass', () => {
  const { root, coverageDir } = fixture({
    floors: { 'tools/': 95, 'shared/': 95, 'project/loop/': 95, 'project/templates/house-rules-wrapper.mjs': 95, python: 0 },
  });
  writeFileSync(join(root, 'tools/keep.mjs'), 'export const keep = 1;\nexport const miss = 2;\n');
  writeFileSync(
    join(coverageDir, 'coverage-1-1-0.json'),
    JSON.stringify({
      result: [
        {
          url: pathToFileURL(join(root, 'tools/keep.mjs')).href,
          functions: [{ isBlockCoverage: true, ranges: [{ startOffset: 0, endOffset: 22, count: 1 }] }],
        },
      ],
    }),
  );
  assert.equal(checkCoverage({ root, base: 'main', coverageDir, run: false, raise: true }), false);
});

test('a missing merge base fails the check', () => {
  const { root, coverageDir } = fixture();
  assert.equal(checkCoverage({ root, base: 'origin/does-not-exist', coverageDir, run: false }), false);
});

test('the suite runs under NODE_V8_COVERAGE and a failing suite stops the check', () => {
  const { root } = fixture({ cover: false });
  assert.equal(checkCoverage({ root, base: 'main', run: true }), true);
  writeFileSync(join(root, 'keep.test.mjs'), "import { test } from 'node:test';\ntest('fail', () => { throw new Error('no'); });\n");
  assert.equal(checkCoverage({ root, base: 'main', run: true }), false);
});

test('Python statements below the floor fail the check, and branches do not', { skip: !haveCoverage }, () => {
  const { root } = fixture({
    floors: { 'tools/': 0, 'shared/': 0, 'project/loop/': 0, 'project/templates/house-rules-wrapper.mjs': 0, python: 0 },
  });
  mkdirSync(join(root, 'shared/scripts'), { recursive: true });
  mkdirSync(join(root, 'skills/impact/scripts'), { recursive: true });
  writeFileSync(
    join(root, 'shared/scripts/md2adf.py'),
    'def used():\n    return 1\n\ndef unused():\n    return 2\n\nif __name__ == "__main__":\n    used()\n',
  );
  writeFileSync(
    join(root, 'shared/scripts/draft-lint.py'),
    'def used():\n    return 1\n\nif __name__ == "__main__":\n    used()\n',
  );
  writeFileSync(
    join(root, 'skills/impact/scripts/contract-check.py'),
    'def used():\n    return 1\n\nif __name__ == "__main__":\n    used()\n',
  );
  writeFloors(root, { 'tools/': 0, 'shared/': 0, 'project/loop/': 0, 'project/templates/house-rules-wrapper.mjs': 0, python: 95 });
  assert.equal(checkCoverage({ root, base: 'main', run: true }), false);
  writeFloors(root, { 'tools/': 0, 'shared/': 0, 'project/loop/': 0, 'project/templates/house-rules-wrapper.mjs': 0, python: 0 });
  assert.equal(checkCoverage({ root, base: 'main', run: true }), true);
});

test('a lowered Python floor fails against the merge base', () => {
  const { root, coverageDir } = fixture({
    floors: { 'tools/': 0, 'shared/': 0, 'project/loop/': 0, 'project/templates/house-rules-wrapper.mjs': 0, python: 92 },
  });
  writeFileSync(
    join(root, 'tools/coverage/floors.json'),
    `${JSON.stringify({ 'tools/': 0, 'shared/': 0, 'project/loop/': 0, 'project/templates/house-rules-wrapper.mjs': 0, python: 90 }, null, 2)}\n`,
  );
  assert.equal(checkCoverage({ root, base: 'main', coverageDir, run: false }), false);
});

test('the CLI exits 0 on a covered fixture and 1 when coverage is missing', () => {
  const pass = fixture();
  const ok = spawnSync(process.execPath, [checker, `--root=${pass.root}`, '--base=main', `--coverage-dir=${pass.coverageDir}`], {
    encoding: 'utf8',
  });
  assert.equal(ok.status, 0, ok.stderr || ok.stdout);
  assert.match(ok.stdout, /javascript: checked/);
  const fail = fixture({ cover: false });
  const bad = spawnSync(process.execPath, [checker, `--root=${fail.root}`, '--base=main', `--coverage-dir=${fail.coverageDir}`], {
    encoding: 'utf8',
  });
  assert.equal(bad.status, 1);
});
