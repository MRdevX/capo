import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const hooks = dirname(fileURLToPath(import.meta.url));
const tmp = mkdtempSync(join(tmpdir(), 'outbound-gate-'));
const repos = { TMP: join(tmp, 'main'), SEC: join(tmp, 'x') };
spawnSync('git', ['init', '-q', '-b', 'main', repos.TMP]);
spawnSync('git', ['init', '-q', '-b', 'security/x', repos.SEC]);
writeFileSync(join(tmp, 'auto-branches'), 'security/*\n');

function decision(command) {
  const result = spawnSync('zsh', [join(hooks, 'outbound-gate.sh')], {
    input: JSON.stringify({ tool_input: { command }, cwd: repos.TMP }),
    env: { ...process.env, OUTBOUND_GATE_AUTO_BRANCHES: join(tmp, 'auto-branches') },
    encoding: 'utf8',
  });
  return result.stdout.trim() ? JSON.parse(result.stdout).hookSpecificOutput.permissionDecision : 'allow';
}

const cases = readFileSync(join(hooks, 'fixtures/outbound-gate.cases'), 'utf8')
  .split('\n')
  .filter((line) => line && !line.startsWith('#'))
  .map((line) => {
    const [want, ...rest] = line.split('\t');
    const command = rest.join('\t').replaceAll('{TMP}', repos.TMP).replaceAll('{SEC}', repos.SEC).replaceAll('\\n', '\n');
    return { want, command };
  });

for (const { want, command } of cases) {
  test(`${want}: ${command}`, () => assert.equal(decision(command), want));
}
