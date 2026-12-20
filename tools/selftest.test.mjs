import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { test } from 'node:test';
import { source } from './cli/install-map.mjs';

for (const script of ['shared/scripts/md2adf.py', 'shared/scripts/draft-lint.py', 'skills/impact/scripts/contract-check.py']) {
  test(`${script} --selftest passes`, () => {
    const result = spawnSync('python3', ['-I', join(source, script), '--selftest'], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stdout + result.stderr);
  });
}
