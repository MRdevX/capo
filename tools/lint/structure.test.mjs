import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { agentProblems, conflictProblems, directoryProblems, labelProblems, layoutProblems, linkProblems, loopScriptProblems, repoProblems, scriptProblems, skillProblems, triggerProblems, versionProblems, wordingProblems } from './structure.mjs';

function skill(text, extra = []) {
  const dir = join(mkdtempSync(join(tmpdir(), 'lint-skill-')), 'demo');
  mkdirSync(dir);
  writeFileSync(join(dir, 'SKILL.md'), text);
  for (const name of extra) writeFileSync(join(dir, name), '');
  return dir;
}

const good = '---\nname: demo\ndescription: >-\n  Does a thing. Use when asked.\nargument-hint: "<id>"\n---\n\n## 1. Do\n\n## 2. Check\n\n## Report\n';

test('this repo follows its own conventions', () => {
  assert.deepEqual(repoProblems(), []);
});

test('a skill in the house shape passes', () => {
  assert.deepEqual(skillProblems(skill(good)), []);
});

test('a skill is flagged for key order, description style, an H1, a stray file and a misnamed last section', () => {
  const bad = '---\ndescription: Does a thing.\nname: demo\nargument-hint: <id>\n---\n\n# Demo\n\n## 1. Do\n\n## 3. Check\n\n## Hand back\n';
  const problems = skillProblems(skill(bad, ['notes.md'])).join('\n');
  for (const expected of ['notes.md', 'frontmatter order', 'folded', 'double-quoted', 'H1', 'should be `## Report`', 'not consecutive']) {
    assert.match(problems, new RegExp(expected));
  }
});

test('a description starts with a job label from the list', () => {
  assert.deepEqual(labelProblems('---\nname: demo\ndescription: >-\n  Review: Does a thing.\n---\n', ['Review']), []);
  assert.match(labelProblems(good, ['Review']).join(), /does not start with a job label \(Review\)/);
});

test('a skill description says when to use it, even across a line break', () => {
  assert.deepEqual(triggerProblems('---\nname: demo\ndescription: >-\n  Does a thing. Use\n  when asked.\n---\n'), []);
  assert.match(triggerProblems('---\nname: demo\ndescription: >-\n  Does a thing. Use after a move.\n---\n').join(), /no `Use when/);
});

test('a heading inside a fenced template is not the skill title', () => {
  assert.deepEqual(skillProblems(skill(`${good}\n\`\`\`markdown\n# ABC-123 title\n## Output\n\`\`\`\n`)), []);
});

test('an agent reports under Return and keeps the key order', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'lint-agent-')), 'demo.md');
  writeFileSync(file, '---\nname: demo\ndescription: >-\n  Checks.\nmodel: inherit\ntools: Read\n---\n\n## Output\n');
  const problems = agentProblems(file).join('\n');
  assert.match(problems, /frontmatter order/);
  assert.match(problems, /should be `## Return`/);
});

test('links must resolve and stay out of other skills', () => {
  const root = mkdtempSync(join(tmpdir(), 'lint-links-'));
  mkdirSync(join(root, 'skills/fetch-a'), { recursive: true });
  mkdirSync(join(root, 'skills/fetch-b/references'), { recursive: true });
  writeFileSync(join(root, 'skills/fetch-b/references/x.md'), '');
  const file = join(root, 'skills/fetch-a/SKILL.md');
  const text = "[gone](references/gone.md) [x](../fetch-b/references/x.md) the `fetch-b` skill's `references/x.md` and `[a](skipped.md)`\n```bash\n<fetch-b>/scripts/run.sh\n```\n";
  const problems = linkProblems(file, text, root).join('\n');
  assert.match(problems, /gone\.md` does not resolve/);
  assert.match(problems, /links into the `fetch-b` skill/);
  assert.doesNotMatch(problems, /skipped/);
});

test('links from skills and shared stay inside what sync copies', () => {
  const root = mkdtempSync(join(tmpdir(), 'lint-vendored-'));
  mkdirSync(join(root, 'shared/references'), { recursive: true });
  writeFileSync(join(root, 'NOTICE.md'), '');
  writeFileSync(join(root, 'shared/references/y.md'), '');
  const file = join(root, 'shared/references/x.md');
  const problems = linkProblems(file, '[n](../../NOTICE.md) [y](y.md)', root).join('\n');
  assert.match(problems, /`\.\.\/\.\.\/NOTICE\.md` leaves the files sync copies/);
  assert.doesNotMatch(problems, /y\.md/);
});

test('text agents read never cites in prose, uses a skill placeholder, another example id or the word ADR', () => {
  const text = "the `fetch-b` skill's `references/x.md`, <fetch-b>/scripts/run.sh, XYZ-12, an ADR";
  assert.equal(wordingProblems(text).length, 4);
  assert.deepEqual(wordingProblems('[`x.md`](../../shared/references/x.md), <shared>/scripts/run.sh, ABC-123, AREA-1, HR-0015, DR-0004'), []);
});

test('a leftover merge-conflict marker fails with its line, a table or a heading underline does not', () => {
  for (const marker of ['<<<<<<< HEAD', '||||||| parent of 1234567 (feat: x)', '|||||||', '>>>>>>> feat/x']) {
    assert.deepEqual(conflictProblems(`text\n${marker}\nmore`), ['line 2 is a leftover merge-conflict marker']);
  }
  assert.deepEqual(conflictProblems('Title\n=======\n| a | b |\n||||||||\n`<<<<<<< HEAD` in prose\n'), []);
});

test('a script needs the bash shebang, a purpose line and strict mode', () => {
  const root = '/repo';
  assert.deepEqual(scriptProblems('/repo/shared/scripts/a.sh', '#!/usr/bin/env bash\n# Does a.\nset -euo pipefail\n', root), []);
  assert.deepEqual(scriptProblems('/repo/project/hooks/a.sh', '#!/usr/bin/env bash\n# Hook. Fails open.\nset -uo pipefail\n', root), []);
  assert.equal(scriptProblems('/repo/shared/scripts/a.sh', '#!/bin/bash\nset -u\n', root).length, 3);
});

test('a script name is kebab-case, and only lib/git.sh looks up the main checkout or the owner', () => {
  const root = '/repo';
  const ok = '#!/usr/bin/env bash\n# Does a.\nset -euo pipefail\n';
  assert.match(scriptProblems('/repo/shared/scripts/do_it.sh', ok, root).join(), /kebab-case/);
  const lookup = `${ok}main=$(git rev-parse --path-format=absolute --git-common-dir)\n`;
  assert.match(scriptProblems('/repo/shared/scripts/a.sh', lookup, root).join(), /lib\/git\.sh/);
  assert.deepEqual(scriptProblems('/repo/shared/scripts/lib/git.sh', lookup.replace('set -euo pipefail\n', ''), root), []);
  assert.deepEqual(scriptProblems('/repo/project/hooks/post-compact.sh', lookup.replace('-euo', '-uo'), root), []);
});

test('loop scripts share lib/cli.mjs, and the two manifests carry one version', () => {
  assert.deepEqual(loopScriptProblems("import { out } from './lib/cli.mjs';"), []);
  assert.equal(loopScriptProblems("console.log('{}')").length, 1);
  const root = mkdtempSync(join(tmpdir(), 'lint-version-'));
  mkdirSync(join(root, '.claude-plugin'));
  writeFileSync(join(root, 'package.json'), '{"version":"1.2.0"}');
  writeFileSync(join(root, '.claude-plugin/plugin.json'), '{"version":"1.2.0"}');
  assert.deepEqual(versionProblems(root), []);
  writeFileSync(join(root, 'package.json'), '{"version":"1.3.0"}');
  assert.match(versionProblems(root).join(), /must match/);
});

test('a top-level bin folder fails, since claude.ai and Cowork refuse a plugin that has one', () => {
  const root = mkdtempSync(join(tmpdir(), 'lint-layout-'));
  assert.deepEqual(layoutProblems(root), []);
  mkdirSync(join(root, 'bin'));
  assert.match(layoutProblems(root).join(), /top-level `bin\/` folder/);
});

test('a hooks, monitors or server file at the plugin root fails, and so does its key in plugin.json', () => {
  const root = mkdtempSync(join(tmpdir(), 'lint-layout-'));
  mkdirSync(join(root, 'hooks'));
  writeFileSync(join(root, '.mcp.json'), '{}');
  mkdirSync(join(root, '.claude-plugin'));
  writeFileSync(join(root, '.claude-plugin/plugin.json'), '{"name":"demo","hooks":"./project/hooks.json"}');
  const problems = layoutProblems(root).join('\n');
  assert.match(problems, /top-level `hooks`/);
  assert.match(problems, /top-level `\.mcp\.json`/);
  assert.match(problems, /plugin\.json has `hooks`/);
});

test('a file the plugin directory refuses fails: over 256 KiB, a binary that is no image, more than 512 files', () => {
  const root = mkdtempSync(join(tmpdir(), 'lint-directory-'));
  writeFileSync(join(root, 'ok.md'), 'text');
  writeFileSync(join(root, 'logo.png'), Buffer.from([0x89, 0x50, 0, 0]));
  writeFileSync(join(root, 'big.md'), 'x'.repeat(256 * 1024 + 1));
  writeFileSync(join(root, 'tool.bin'), Buffer.from([1, 0, 2]));
  assert.deepEqual(directoryProblems(root, ['ok.md', 'logo.png']), []);
  assert.match(directoryProblems(root, ['big.md']).join(), /big\.md: over 256 KiB/);
  assert.match(directoryProblems(root, ['tool.bin']).join(), /tool\.bin: a binary that is not an image/);
  assert.match(directoryProblems(root, Array(513).fill('ok.md')).join(), /^513 files/);
});

test('a shared file links a skill by its public URL, since a plugin-mode project has no skills', () => {
  const root = mkdtempSync(join(tmpdir(), 'lint-shared-skill-'));
  mkdirSync(join(root, 'shared/references'), { recursive: true });
  mkdirSync(join(root, 'skills/verify'), { recursive: true });
  writeFileSync(join(root, 'skills/verify/SKILL.md'), '');
  const file = join(root, 'shared/references/x.md');
  const problems = linkProblems(file, '[v](../../skills/verify/SKILL.md) [u](https://github.com/MRdevX/capo/blob/main/skills/verify/SKILL.md)', root);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /`\.\.\/\.\.\/skills\/verify\/SKILL\.md` points into a skill/);
});
