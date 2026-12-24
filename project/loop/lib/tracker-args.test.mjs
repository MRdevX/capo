import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { parseArgs } from './cli.mjs';
import { assigneeChoice, descriptionChange, orderOf } from './tracker-args.mjs';

function withFile(text, check) {
  const dir = mkdtempSync(join(tmpdir(), 'tracker-args-'));
  try {
    const file = join(dir, 'patch.json');
    writeFileSync(file, text);
    check(file);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('a patch file may be a list of ops or an object with a patch list', () => {
  const ops = [{ op: 'append', text: '!' }];
  for (const text of [JSON.stringify(ops), JSON.stringify({ patch: ops })]) {
    withFile(text, (file) => assert.equal(descriptionChange(parseArgs(['--patch-file', file]))('hi'), 'hi!'));
  }
});

test('no description flag means no new description', () => {
  assert.equal(descriptionChange(parseArgs([]))('hi'), undefined);
});

test('--order is a comma-separated list, blanks dropped', () => {
  assert.deepEqual(orderOf(parseArgs(['--order', 'ABC-1, ABC-2,,'])), ['ABC-1', 'ABC-2']);
});

test('--assignee accepts me or none, and no flag means no change', () => {
  assert.equal(assigneeChoice(parseArgs(['--assignee', 'me'])), 'me');
  assert.equal(assigneeChoice(parseArgs(['--assignee', 'none'])), 'none');
  assert.equal(assigneeChoice(parseArgs([])), undefined);
});

test('a description file replaces the current text', () => {
  withFile('replaced', (file) => {
    assert.equal(descriptionChange(parseArgs(['--description-file', file]))('hi'), 'replaced');
  });
});
