import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

test('outbound gate asks, denies and passes every case in tests/outbound-gate.cases', () => {
  const run = spawnSync('zsh', [join(dirname(fileURLToPath(import.meta.url)), 'tests/run.sh')], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stdout + run.stderr);
});
