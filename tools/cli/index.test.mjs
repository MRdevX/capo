import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { render } from './index.mjs';
import { sourcePaths } from './install-map.mjs';

const readme = readFileSync(sourcePaths.readme, 'utf8');

test('the README index matches the skills and agents on disk', () => {
  assert.ok(readme.includes(render()), 'stale index: run `node tools/cli/index.mjs --write`');
});

test('the index command prints the same table the README check uses', () => {
  const printed = execFileSync(process.execPath, [fileURLToPath(new URL('./index.mjs', import.meta.url))], { encoding: 'utf8' });
  assert.equal(printed, `${render()}\n`);
  assert.match(printed, /<!-- index:start -->/);
  assert.match(printed, /<!-- index:end -->/);
});
