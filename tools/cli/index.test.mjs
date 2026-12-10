import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { render } from './index.mjs';
import { sourcePaths } from './install-map.mjs';

const readme = readFileSync(sourcePaths.readme, 'utf8');

test('the README index matches the skills and agents on disk', () => {
  assert.ok(readme.includes(render()), 'stale index: run `node tools/cli/index.mjs --write`');
});
