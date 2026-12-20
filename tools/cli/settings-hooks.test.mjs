import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mergeHouseHooks, missingHouseHooks } from './settings-hooks.mjs';

const cloudHook = {
  hooks: [{ type: 'command', command: 'bash "$CLAUDE_PROJECT_DIR/.agents/cloud-session-start.sh"' }],
};

test('adds the house hooks and keeps the project hooks and other settings', () => {
  const merged = mergeHouseHooks({ permissions: { allow: ['Bash(pnpm test)'] }, hooks: { SessionStart: [cloudHook] } });
  assert.deepEqual(merged.permissions, { allow: ['Bash(pnpm test)'] });
  assert.deepEqual(merged.hooks.SessionStart[0], cloudHook);
  assert.equal(merged.hooks.SessionStart[1].matcher, 'compact');
  assert.equal(merged.hooks.PreToolUse[0].matcher, 'Bash');
  assert.equal(merged.hooks.PostToolUse[0].matcher, 'Edit|Write|MultiEdit');
  assert.deepEqual(missingHouseHooks(merged), []);
});

test('merging twice gives the same settings', () => {
  const once = mergeHouseHooks({ hooks: { SessionStart: [cloudHook] } });
  assert.deepEqual(mergeHouseHooks(once), once);
});

test('reports the hooks a project lacks', () => {
  assert.deepEqual(missingHouseHooks({}), ['guard-bash.sh', 'format-on-edit.sh', 'post-compact.sh']);
});

test('a hook group without a hooks list is dropped instead of crashing the merge', () => {
  const merged = mergeHouseHooks({ hooks: { PreToolUse: [{ matcher: 'Bash' }] } });
  assert.deepEqual(missingHouseHooks(merged), []);
});
