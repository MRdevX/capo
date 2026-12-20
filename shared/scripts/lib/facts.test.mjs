import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { factRows, inlineTokens } from './facts.mjs';

const lib = dirname(fileURLToPath(import.meta.url));

test('factRows finds the same rows as fact_rows in facts.sh, bold or not', () => {
  const text = '| Gate | `npm test` |\n| **Gate** | `make check` |\n|Gate|x|\n| Gatekeeper | no |\n| Service map | `docs/map.md` |\n';
  const file = join(mkdtempSync(join(tmpdir(), 'facts-')), 'AGENTS.md');
  writeFileSync(file, text);
  for (const name of ['Gate', 'Service map']) {
    const shell = execFileSync('bash', ['-c', `. "${lib}/git.sh"; . "${lib}/facts.sh"; fact_rows "$1" "$2"`, '-', name, file], { encoding: 'utf8' });
    assert.deepEqual(factRows(name, text), shell.trim().split('\n'));
  }
});

test('inlineTokens skips fenced blocks and keeps line numbers', () => {
  assert.deepEqual(inlineTokens('`a` and `b`\n```\n`c`\n```\n`d'), [
    { line: 1, token: 'a' },
    { line: 1, token: 'b' },
  ]);
});
