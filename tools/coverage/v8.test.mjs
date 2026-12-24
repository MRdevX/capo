import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { coverageFiles, hitsFromScript, readCoverage, remapPath, remapUrl, sourceLines, uncoveredFile } from './v8.mjs';

const SOURCE = 'const a = 1;\nif (a) {\n  missing();\n}\n';
const LINE3 = sourceLines(SOURCE)[2];

function coverageDir() {
  return mkdtempSync(join(tmpdir(), 'v8-cov-'));
}

function writeCoverage(dir, name, scripts) {
  writeFileSync(join(dir, name), JSON.stringify({ result: scripts }));
}

test('source lines keep Node offsets, and a blank line starts covered', () => {
  const lines = sourceLines('ab\n\ncd');
  assert.equal(lines.length, 3);
  assert.equal(lines[0].endOffset, 2);
  assert.equal(lines[1].count, 1);
  assert.equal(lines[2].startOffset, 4);
});

test('hitsFromScript marks a fully covered range and an uncovered nested range', () => {
  const hits = hitsFromScript(
    {
      functions: [
        {
          isBlockCoverage: true,
          ranges: [
            { startOffset: 0, endOffset: SOURCE.length, count: 1 },
            { startOffset: LINE3.startOffset, endOffset: LINE3.endOffset, count: 0 },
          ],
        },
      ],
    },
    SOURCE,
  );
  assert.equal(hits.lines.get(1), true);
  assert.equal(hits.lines.get(3), false);
  assert.equal([...hits.branches.values()].filter(Boolean).length, 1);
});

test('an unloaded file leaves non-empty lines uncovered', () => {
  const hits = uncoveredFile('one\n\ntwo\n');
  assert.equal(hits.lines.get(1), false);
  assert.equal(hits.lines.get(2), true);
  assert.equal(hits.lines.get(3), false);
});

test('a ticket-loop copy remaps onto project/loop when the source file exists', () => {
  const root = mkdtempSync(join(tmpdir(), 'v8-root-'));
  mkdirSync(join(root, 'project/loop'), { recursive: true });
  writeFileSync(join(root, 'project/loop/entry.mjs'), 'export const n = 1;\n');
  const copy = join(root, 'tmp/repo/.agents/loop/entry.mjs');
  mkdirSync(join(root, 'tmp/repo/.agents/loop'), { recursive: true });
  writeFileSync(copy, 'export const n = 1;\n');
  assert.equal(remapPath(copy, root), join(root, 'project/loop/entry.mjs'));
  assert.equal(remapUrl(pathToFileURL(copy).href, root), join(root, 'project/loop/entry.mjs'));
  assert.equal(remapUrl('node:fs', root), null);
  assert.equal(remapUrl('not a url', root), null);
  assert.equal(remapUrl('file://%', root), null);
  assert.equal(remapPath(join(root, 'tmp/repo/.agents/loop/missing.mjs'), root), join(root, 'tmp/repo/.agents/loop/missing.mjs'));
});

test('readCoverage remaps copies, unions hits, and ignores files outside the root', () => {
  const root = mkdtempSync(join(tmpdir(), 'v8-root-'));
  mkdirSync(join(root, 'project/loop'), { recursive: true });
  const source = join(root, 'project/loop/entry.mjs');
  writeFileSync(source, SOURCE);
  const copy = join(tmpdir(), `loop-${Date.now()}`, 'repo/.agents/loop/entry.mjs');
  mkdirSync(join(copy, '..'), { recursive: true });
  writeFileSync(copy, SOURCE);
  const dir = coverageDir();
  writeCoverage(dir, 'coverage-1-1-0.json', [
    {
      url: pathToFileURL(copy).href,
      functions: [{ isBlockCoverage: true, ranges: [{ startOffset: 0, endOffset: SOURCE.length, count: 1 }] }],
    },
    {
      url: pathToFileURL(join(tmpdir(), 'outside.mjs')).href,
      functions: [{ isBlockCoverage: true, ranges: [{ startOffset: 0, endOffset: 1, count: 1 }] }],
    },
  ]);
  writeFileSync(join(dir, 'coverage-2-2-0.json'), '{');
  writeFileSync(join(dir, 'notes.txt'), 'no');
  const report = readCoverage(dir, root);
  assert.equal(report.get('project/loop/entry.mjs').lines.get(1), true);
  assert.equal(report.has('outside.mjs'), false);
  assert.deepEqual(coverageFiles(join(dir, 'missing')), []);
  assert.equal(readCoverage(join(dir, 'missing'), root), null);
});

test('two processes covering different lines merge into one file report', () => {
  const root = mkdtempSync(join(tmpdir(), 'v8-root-'));
  mkdirSync(join(root, 'tools'), { recursive: true });
  const file = join(root, 'tools/sample.mjs');
  const source = 'const a = 1;\nconst b = 2;\n';
  writeFileSync(file, source);
  const dir = coverageDir();
  const url = pathToFileURL(file).href;
  writeCoverage(dir, 'coverage-1-1-0.json', [
    { url, functions: [{ isBlockCoverage: true, ranges: [{ startOffset: 0, endOffset: 12, count: 1 }] }] },
  ]);
  writeCoverage(dir, 'coverage-2-2-0.json', [
    { url, functions: [{ isBlockCoverage: true, ranges: [{ startOffset: 13, endOffset: 25, count: 1 }] }] },
  ]);
  const lines = readCoverage(dir, root).get('tools/sample.mjs').lines;
  assert.equal(lines.get(1), true);
  assert.equal(lines.get(2), true);
});
