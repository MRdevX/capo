import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyPatch, PatchError } from './description-patch.mjs';

const ticket = '## Why\n\nold text\n\n## Scope\n\nA\n\n## Acceptance\n\nB\n';

test('applies every op in order, like the Linear MCP patch', () => {
  const patched = applyPatch(ticket, [
    { op: 'replace', old_string: 'old text', new_string: 'new text' },
    { op: 'insert_after', anchor: '## Scope\n\n', text: 'pre-' },
    { op: 'insert_before', anchor: '## Acceptance', text: '## Out of scope\n\nC\n\n' },
    { op: 'replace_range', from: 'B', to: '\n', new_string: '- one\n- two' },
    { op: 'prepend', text: 'Blocked by ABC-1.\n\n' },
    { op: 'append', text: '\n## References\n' },
  ]);
  assert.equal(
    patched,
    'Blocked by ABC-1.\n\n## Why\n\nnew text\n\n## Scope\n\npre-A\n\n## Out of scope\n\nC\n\n## Acceptance\n\n- one\n- two\n\n## References\n',
  );
});

test('inserts replacement text literally, so $& and $1 survive', () => {
  assert.equal(
    applyPatch('a x b', [{ op: 'replace', old_string: 'x', new_string: '$& $1' }]),
    'a $& $1 b',
  );
});

test('replace_all replaces every match', () => {
  assert.equal(
    applyPatch('x x', [{ op: 'replace', old_string: 'x', new_string: 'y', replace_all: true }]),
    'y y',
  );
});

test('refuses an anchor that matches twice, so a patch never lands in the wrong section', () => {
  assert.throws(
    () => applyPatch(ticket, [{ op: 'replace', old_string: '\n\n', new_string: '' }]),
    PatchError,
  );
});

test('refuses a missing anchor and leaves nothing half-applied', () => {
  assert.throws(
    () =>
      applyPatch(ticket, [
        { op: 'append', text: 'x' },
        { op: 'insert_before', anchor: 'nope', text: 'y' },
      ]),
    /anchor not found/,
  );
});

test('refuses an unknown op', () => {
  assert.throws(() => applyPatch(ticket, [{ op: 'delete' }]), /Unknown patch op/);
});
