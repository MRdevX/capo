import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { houseDenyRules } from './settings-permissions.mjs';

const source = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const skills = readdirSync(join(source, 'skills'));
const agents = readdirSync(join(source, 'agents'));

function isLink(path) {
  try {
    return lstatSync(path).isSymbolicLink();
  } catch {
    return false;
  }
}

function install(home, ...flags) {
  execFileSync('node', [join(source, 'tools/cli/house-rules.mjs'), 'install', ...flags], {
    env: { ...process.env, HOME: home },
    stdio: 'pipe',
  });
}

function homeWithForeignSkill() {
  const home = mkdtempSync(join(tmpdir(), 'house-rules-home-'));
  const elsewhere = mkdtempSync(join(tmpdir(), 'other-skills-'));
  mkdirSync(join(home, '.claude/skills'), { recursive: true });
  symlinkSync(elsewhere, join(home, '.claude/skills/private-notes'));
  return home;
}

test('install --global links every skill and subagent and keeps skills from other repos', () => {
  const home = homeWithForeignSkill();
  install(home, '--global');
  for (const skill of skills) {
    assert.equal(readlinkSync(join(home, '.claude/skills', skill)), join(source, 'skills', skill));
  }
  for (const agent of agents) {
    assert.equal(readlinkSync(join(home, '.claude/agents', agent)), join(source, 'agents', agent));
  }
  assert.ok(lstatSync(join(home, '.claude/skills/private-notes')).isSymbolicLink());
});

test('plain install after --global goes back to the global-only skill and keeps foreign links', () => {
  const home = homeWithForeignSkill();
  install(home, '--global');
  install(home);
  assert.deepEqual(readdirSync(join(home, '.claude/skills')).sort(), ['onboard', 'private-notes']);
  assert.deepEqual(existsSync(join(home, '.claude/agents')) ? readdirSync(join(home, '.claude/agents')) : [], []);
});

test('install and sync remove copies and links left from earlier names', () => {
  const home = mkdtempSync(join(tmpdir(), 'house-rules-home-'));
  mkdirSync(join(home, '.claude/skills'), { recursive: true });
  symlinkSync(join(source, 'skills/mr-work'), join(home, '.claude/skills/mr-work'));
  symlinkSync(join(source, 'skills/vet'), join(home, '.claude/skills/vet'));
  install(home, '--global');
  assert.equal(existsSync(join(home, '.claude/skills/mr-work')) || isLink(join(home, '.claude/skills/mr-work')), false);
  assert.equal(isLink(join(home, '.claude/skills/vet')), false);

  const project = mkdtempSync(join(tmpdir(), 'house-rules-project-'));
  execFileSync('git', ['init', '--quiet'], { cwd: project });
  mkdirSync(join(project, '.agents/skills/mr-review'), { recursive: true });
  writeFileSync(join(project, '.agents/skills/mr-review/SKILL.md'), 'old\n');
  mkdirSync(join(project, '.claude/agents'), { recursive: true });
  writeFileSync(join(project, '.claude/agents/mr-sec.md'), 'old\n');
  for (const name of ['vet', 'fetch']) {
    mkdirSync(join(project, `.agents/skills/${name}`), { recursive: true });
    writeFileSync(join(project, `.agents/skills/${name}/SKILL.md`), 'old\n');
  }
  writeFileSync(join(project, '.agents/house-rules.lock.json'), JSON.stringify({ files: { '.agents/skills/vet/SKILL.md': 'x' } }));
  execFileSync('node', [join(source, 'tools/cli/house-rules.mjs'), 'sync', `--project=${project}`], { stdio: 'pipe' });
  assert.equal(existsSync(join(project, '.agents/skills/mr-review')), false);
  assert.equal(existsSync(join(project, '.claude/agents/mr-sec.md')), false);
  assert.equal(existsSync(join(project, '.agents/skills/vet')), false);
  assert.ok(existsSync(join(project, '.agents/skills/fetch/SKILL.md')), 'a skill the project owns is kept');
  assert.ok(existsSync(join(project, '.agents/skills/review/SKILL.md')));
  assert.ok(existsSync(join(project, '.claude/agents/furio.md')));
});

test('status scans HOUSE_RULES_ROOT and fails clearly when the root is missing', () => {
  const root = mkdtempSync(join(tmpdir(), 'house-rules-root-'));
  mkdirSync(join(root, 'org/repo/.agents'), { recursive: true });
  writeFileSync(join(root, 'org/repo/.agents/house-rules.lock.json'), JSON.stringify({ files: {} }));
  const status = (rootDir) =>
    spawnSync('node', [join(source, 'tools/cli/house-rules.mjs'), 'status'], {
      env: { ...process.env, HOME: mkdtempSync(join(tmpdir(), 'house-rules-home-')), HOUSE_RULES_ROOT: rootDir },
      encoding: 'utf8',
    });

  const found = status(root);
  assert.equal(found.status, 0, found.stderr);
  assert.match(found.stdout, /org\/repo/);

  const missing = status(join(root, 'nope'));
  assert.notEqual(missing.status, 0);
  assert.match(missing.stderr, /--root/);
});

test('status names a project whose wrapper still runs bin/house-rules.mjs, and not one on the template', () => {
  const root = mkdtempSync(join(tmpdir(), 'house-rules-root-'));
  for (const repo of ['old', 'new']) {
    mkdirSync(join(root, `org/${repo}/.agents`), { recursive: true });
    mkdirSync(join(root, `org/${repo}/scripts`), { recursive: true });
    writeFileSync(join(root, `org/${repo}/.agents/house-rules.lock.json`), JSON.stringify({ files: {} }));
  }
  writeFileSync(join(root, 'org/old/scripts/house-rules.mjs'), "[join(checkout, 'bin/house-rules.mjs'), command]\n");
  writeFileSync(
    join(root, 'org/new/scripts/house-rules.mjs'),
    readFileSync(join(source, 'project/templates/house-rules-wrapper.mjs'), 'utf8'),
  );
  const result = spawnSync('node', [join(source, 'tools/cli/house-rules.mjs'), 'status', `--root=${root}`], {
    env: { ...process.env, HOME: mkdtempSync(join(tmpdir(), 'house-rules-home-')) },
    encoding: 'utf8',
  });

  assert.equal(result.status, 0, result.stderr);
  const line = (repo) => result.stdout.split('\n').find((text) => text.includes(`org/${repo}`)) ?? '';
  assert.match(line('old'), /scripts\/house-rules\.mjs runs bin\/house-rules\.mjs; change it to tools\/cli\/house-rules\.mjs/);
  assert.doesNotMatch(line('new'), /bin\/house-rules/);
});

test('sync moves the lock to the source commit even when no vendored file changed', () => {
  const project = mkdtempSync(join(tmpdir(), 'house-rules-project-'));
  execFileSync('git', ['init', '--quiet'], { cwd: project });
  const sync = () =>
    execFileSync('node', [join(source, 'tools/cli/house-rules.mjs'), 'sync', `--project=${project}`], { stdio: 'pipe' });
  const lockPath = join(project, '.agents/house-rules.lock.json');

  sync();
  const synced = JSON.parse(readFileSync(lockPath, 'utf8'));
  writeFileSync(lockPath, JSON.stringify({ ...synced, commit: 'squashed-branch-tip' }));
  sync();

  assert.equal(JSON.parse(readFileSync(lockPath, 'utf8')).commit, synced.commit);
});

test('sync removes a file the previous lock lists and the source no longer has, and never vendors tests', () => {
  const project = mkdtempSync(join(tmpdir(), 'house-rules-project-'));
  execFileSync('git', ['init', '--quiet'], { cwd: project });
  const sync = () =>
    execFileSync('node', [join(source, 'tools/cli/house-rules.mjs'), 'sync', `--project=${project}`], { stdio: 'pipe' });
  const lockPath = join(project, '.agents/house-rules.lock.json');

  sync();
  const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
  const gone = '.agents/skills/handle/old-folder/dropped.md';
  mkdirSync(dirname(join(project, gone)), { recursive: true });
  writeFileSync(join(project, gone), 'old\n');
  writeFileSync(lockPath, JSON.stringify({ ...lock, files: { ...lock.files, [gone]: 'abc' } }));
  sync();

  assert.equal(existsSync(dirname(join(project, gone))), false);
  const files = Object.keys(JSON.parse(readFileSync(lockPath, 'utf8')).files);
  assert.deepEqual(files.filter((file) => /\.test\.|\/tests\//.test(file)), []);
});

test('shared files reach a global install as a link and a project as a copy beside the skills', () => {
  const home = mkdtempSync(join(tmpdir(), 'house-rules-home-'));
  execFileSync('node', [join(source, 'tools/cli/house-rules.mjs'), 'install', '--global'], {
    env: { ...process.env, HOME: home },
    stdio: 'pipe',
  });
  assert.ok(existsSync(join(home, '.claude/skills/handle/../../shared/references/output.md')));
  assert.ok(existsSync(join(home, '.agents/shared/scripts/plan-path.sh')));

  const project = mkdtempSync(join(tmpdir(), 'house-rules-project-'));
  execFileSync('git', ['init', '--quiet'], { cwd: project });
  execFileSync('node', [join(source, 'tools/cli/house-rules.mjs'), 'sync', `--project=${project}`], { stdio: 'pipe' });
  assert.ok(existsSync(join(project, '.agents/shared/references/output.md')));
  assert.equal(readlinkSync(join(project, '.claude/shared')), '../.agents/shared');
  assert.equal(existsSync(join(project, '.agents/shared/scripts/fixtures')), false);
});

test('sync writes the house deny rules, replaces the ones it wrote, and keeps the project rules', () => {
  const project = mkdtempSync(join(tmpdir(), 'house-rules-project-'));
  execFileSync('git', ['init', '--quiet'], { cwd: project });
  const sync = () =>
    execFileSync('node', [join(source, 'tools/cli/house-rules.mjs'), 'sync', `--project=${project}`], { encoding: 'utf8' });
  const settingsPath = join(project, '.claude/settings.json');
  const lockPath = join(project, '.agents/house-rules.lock.json');
  const deny = () => JSON.parse(readFileSync(settingsPath, 'utf8')).permissions.deny;
  const own = ['Read(./.env)', houseDenyRules[0]];
  mkdirSync(dirname(settingsPath), { recursive: true });
  writeFileSync(settingsPath, JSON.stringify({ permissions: { deny: own } }));

  sync();
  assert.deepEqual(deny(), [...own, ...houseDenyRules.slice(1)]);
  assert.deepEqual(JSON.parse(readFileSync(lockPath, 'utf8')).denyRules, houseDenyRules.slice(1));
  assert.doesNotMatch(sync(), /settings\.json|lock\.json/);

  const stale = 'Bash(git push --mirror *)';
  const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
  writeFileSync(lockPath, JSON.stringify({ ...lock, denyRules: [...lock.denyRules, stale] }));
  writeFileSync(settingsPath, JSON.stringify({ permissions: { deny: [...deny(), stale] } }));
  sync();
  assert.deepEqual(deny(), [...own, ...houseDenyRules.slice(1)]);
});
