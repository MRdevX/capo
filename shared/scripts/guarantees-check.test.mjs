import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const script = join(here, 'guarantees-check.mjs');
const repo = dirname(dirname(here));
const fixture = (name) => `shared/scripts/fixtures/guarantees/${name}`;

function check(args, cwd = repo) {
  const result = spawnSync(process.execPath, [script, ...args], { cwd, encoding: 'utf8' });
  return { status: result.status, out: result.stdout, err: result.stderr };
}

function fails(args, lines) {
  const { status, out } = check(args);
  assert.equal(status, 1, out);
  assert.deepEqual(out.trimEnd().split('\n'), lines);
}

test('a table whose ids and proofs hold is ok with its row count', () => {
  const { status, out } = check([fixture('ok.md')]);
  assert.equal(status, 0, out);
  assert.equal(out, 'guarantees: ok (2 rows)\n');
});

test('a Proof path that does not exist', () => {
  const file = fixture('missing-proof.md');
  fails([file], [
    `${file}: AREA-3: proof \`shared/scripts/gone.test.mjs\` does not exist`,
    `${file}: AREA-4: no proof path`,
    `${file}: AREA-5: proof \`shared/scripts\` does not exist`,
  ]);
});

test('an id that appears twice across the files given', () => {
  const [ok, file] = [fixture('ok.md'), fixture('duplicate-id.md')];
  fails([ok, file], [`${file}: AREA-1: id already used in ${ok}`, `${file}: AREA-6: id already used in ${file}`]);
});

test('an id that is not capitals, a hyphen and a number', () => {
  const file = fixture('bad-id.md');
  fails([file], ['area-1', 'AREA1', 'AREA-one'].map((id) => `${file}: ${id}: id is not capitals, a hyphen and a number`));
});

test('a table under Guarantees whose header is not Id, Guarantee, Proof', () => {
  const file = fixture('bad-header.md');
  fails([file], [`${file}: table: header is \`Id | Guarantee | Test\`, not \`Id | Guarantee | Proof\``]);
});

test('no file given has a Guarantees heading', () => {
  const { status, out } = check([fixture('no-tables.md')]);
  assert.equal(status, 0, out);
  assert.equal(out, 'guarantees: no tables\n');
});

test('no argument or a path that does not exist', () => {
  for (const args of [[], [fixture('ok.md'), fixture('absent.md')]]) {
    const { status, out, err } = check(args);
    assert.equal(status, 2, err);
    assert.equal(out, '');
    assert.match(err, /^usage: guarantees-check\.mjs <file or folder>\.\.\.$/m);
  }
  assert.match(check([fixture('absent.md')]).err, /no such path: .*absent\.md/);
});

test('a Proof cell may wrap its path in backticks', () => {
  const dir = mkdtempSync(join(tmpdir(), 'guarantees-check-'));
  writeFileSync(join(dir, 'a.test.ts'), '');
  writeFileSync(join(dir, 'guide.md'), '## Guarantees\n\n| Id | Guarantee | Proof |\n| -- | -- | -- |\n| AREA-1 | Ticked | `a.test.ts` |\n| AREA-2 | Bare | a.test.ts |\n');
  assert.equal(check(['guide.md'], dir).out, 'guarantees: ok (2 rows)\n');
});

test('a folder is read recursively, each file once, with proofs resolved against the working directory', () => {
  const dir = mkdtempSync(join(tmpdir(), 'guarantees-check-'));
  mkdirSync(join(dir, 'docs/guides/area.md'), { recursive: true });
  const table = (id, proof) => `## Guarantees\r\n\r\n| Id | Guarantee | Proof |\r\n| -- | -- | -- |\r\n| ${id} | x | ${proof} |\r\n`;
  writeFileSync(join(dir, 'a.test.ts'), '');
  writeFileSync(join(dir, 'docs/guides/top.md'), table('AREA-1', 'a.test.ts'));
  writeFileSync(join(dir, 'docs/guides/area.md/deep.md'), table('AREA-2', 'gone.test.ts'));
  writeFileSync(join(dir, 'docs/guides/notes.txt'), table('bad', 'gone.test.ts'));
  const { status, out } = check(['docs', 'docs/guides/top.md'], dir);
  assert.equal(status, 1);
  assert.equal(out, 'docs/guides/area.md/deep.md: AREA-2: proof `gone.test.ts` does not exist\n');
});

test('a table written without outer pipes is checked too, and a lone pipe in prose is not a table', () => {
  const dir = mkdtempSync(join(tmpdir(), 'guarantees-check-'));
  writeFileSync(join(dir, 'guide.md'), '## Guarantees\n\nRun `a | b` first.\n\n---\n\nId | Guarantee | Proof\n-- | --------- | -----\nAREA-1 | x | gone.test.ts\n');
  const { status, out } = check(['guide.md'], dir);
  assert.equal(status, 1);
  assert.equal(out, 'guide.md: AREA-1: proof `gone.test.ts` does not exist\n');
});
