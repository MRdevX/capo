import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { listAgents, sourcePaths } from '../install-map.mjs';
import { cursorAgent } from './cursor-agent.mjs';

const agent = (name) => readFileSync(join(sourcePaths.agents, `${name}.md`), 'utf8');
const frontmatter = (text) => text.split('---\n')[1];

test('a reviewer that may not edit becomes readonly and keeps its folded description and body', () => {
  const out = cursorAgent(agent('meadow'));
  assert.match(frontmatter(out), /^name: meadow\ndescription: >-\n  Investigator:/);
  assert.match(frontmatter(out), /\nreadonly: true\n$/);
  assert.doesNotMatch(frontmatter(out), /^(tools|disallowedTools|model|effort):/m);
  assert.equal(out.split('---\n').slice(2).join('---\n'), agent('meadow').split('---\n').slice(2).join('---\n'));
});

test('an agent allowed to edit stays writable', () => {
  assert.doesNotMatch(cursorAgent(agent('christopher')), /readonly/);
});

test('every capo agent renders with a name and a description', () => {
  for (const file of listAgents()) {
    const out = frontmatter(cursorAgent(readFileSync(join(sourcePaths.agents, file), 'utf8')));
    assert.match(out, /^name: /m, file);
    assert.match(out, /^description: /m, file);
  }
});

test('a file without frontmatter is refused', () => {
  assert.throws(() => cursorAgent('# no frontmatter\n'), /no frontmatter/);
});
