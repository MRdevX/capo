import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { listAgents, listSkills, machineSkills, source } from './install-map.mjs';
import { isSymlink as isLink } from './lib/fs.mjs';
import { houseDenyRules } from './settings-permissions.mjs';

const skills = listSkills();
const agents = listAgents();
const freshHome = () => mkdtempSync(join(tmpdir(), 'house-rules-home-'));

function cli(args, { home = freshHome(), env = {} } = {}) {
  return spawnSync(process.execPath, [join(source, 'tools/cli/house-rules.mjs'), ...args], {
    env: { ...process.env, HOME: home, ...env },
    encoding: 'utf8',
  });
}

function ok(args, options) {
  const result = cli(args, options);
  assert.equal(result.status, 0, result.stderr || result.stdout);
  return result.stdout;
}

const install = (home, ...flags) => ok(['install', ...flags], { home });
const syncProject = (project) => ok(['sync', `--project=${project}`]);

function gitProject() {
  const project = mkdtempSync(join(tmpdir(), 'house-rules-project-'));
  execFileSync('git', ['init', '--quiet'], { cwd: project });
  return project;
}

function homeWithForeignSkill() {
  const home = freshHome();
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
  assert.ok(isLink(join(home, '.claude/skills/private-notes')));
});

test('install removes a global house-rules import from CLAUDE.md, and --dry-run only reports it', () => {
  const home = freshHome();
  mkdirSync(join(home, '.claude'), { recursive: true });
  const claude = join(home, '.claude/CLAUDE.md');
  writeFileSync(claude, 'keep me\n@/opt/house-rules.md\n');
  const dry = ok(['install', '--dry-run'], { home });
  assert.match(dry, /\[dry run\]/);
  assert.match(dry, /removed the global rules import/);
  assert.equal(readFileSync(claude, 'utf8'), 'keep me\n@/opt/house-rules.md\n');
  const installed = install(home);
  assert.match(installed, /removed the global rules import/);
  assert.equal(readFileSync(claude, 'utf8'), 'keep me\n');
  const again = install(home);
  assert.match(again, /unchanged/);
});

test('plain install after --global goes back to the machine-only skills and keeps foreign links', () => {
  const home = homeWithForeignSkill();
  install(home, '--global');
  install(home);
  assert.deepEqual(readdirSync(join(home, '.claude/skills')).sort(), [...machineSkills, 'private-notes'].sort());
  assert.deepEqual(existsSync(join(home, '.claude/agents')) ? readdirSync(join(home, '.claude/agents')) : [], []);
});

test('install and sync remove copies and links left from earlier names', () => {
  const home = freshHome();
  mkdirSync(join(home, '.claude/skills'), { recursive: true });
  symlinkSync(join(source, 'skills/mr-work'), join(home, '.claude/skills/mr-work'));
  symlinkSync(join(source, 'skills/vet'), join(home, '.claude/skills/vet'));
  install(home, '--global');
  assert.equal(existsSync(join(home, '.claude/skills/mr-work')) || isLink(join(home, '.claude/skills/mr-work')), false);
  assert.equal(isLink(join(home, '.claude/skills/vet')), false);

  const project = gitProject();
  mkdirSync(join(project, '.agents/skills/mr-review'), { recursive: true });
  writeFileSync(join(project, '.agents/skills/mr-review/SKILL.md'), 'old\n');
  mkdirSync(join(project, '.claude/agents'), { recursive: true });
  writeFileSync(join(project, '.claude/agents/mr-sec.md'), 'old\n');
  for (const name of ['vet', 'fetch']) {
    mkdirSync(join(project, `.agents/skills/${name}`), { recursive: true });
    writeFileSync(join(project, `.agents/skills/${name}/SKILL.md`), 'old\n');
  }
  mkdirSync(join(project, '.agents/skills/house-notes'), { recursive: true });
  writeFileSync(join(project, '.agents/skills/house-notes/SKILL.md'), 'mine\n');
  const listed = ['.agents/skills/vet/SKILL.md', '.agents/skills/mr-review/SKILL.md', '.claude/agents/mr-sec.md'];
  writeFileSync(join(project, '.agents/house-rules.lock.json'), JSON.stringify({ files: Object.fromEntries(listed.map((file) => [file, 'x'])) }));
  syncProject(project);
  assert.equal(existsSync(join(project, '.agents/skills/mr-review')), false);
  assert.equal(existsSync(join(project, '.claude/agents/mr-sec.md')), false);
  assert.equal(existsSync(join(project, '.agents/skills/vet')), false);
  assert.ok(existsSync(join(project, '.agents/skills/fetch/SKILL.md')), 'a skill the project owns is kept');
  assert.ok(existsSync(join(project, '.agents/skills/house-notes/SKILL.md')), 'an own skill with an old capo prefix is kept');
  assert.ok(existsSync(join(project, '.agents/skills/review/SKILL.md')));
  assert.ok(existsSync(join(project, '.claude/agents/furio.md')));
});

test('status scans HOUSE_RULES_ROOT and fails clearly when the root is missing', () => {
  const root = mkdtempSync(join(tmpdir(), 'house-rules-root-'));
  mkdirSync(join(root, 'org/repo/.agents'), { recursive: true });
  writeFileSync(join(root, 'org/repo/.agents/house-rules.lock.json'), JSON.stringify({ files: {} }));
  const status = (rootDir) => cli(['status'], { env: { HOUSE_RULES_ROOT: rootDir } });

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
  const result = cli(['status', `--root=${root}`]);

  assert.equal(result.status, 0, result.stderr);
  const line = (repo) => result.stdout.split('\n').find((text) => text.includes(`org/${repo}`)) ?? '';
  assert.match(line('old'), /scripts\/house-rules\.mjs runs bin\/house-rules\.mjs; change it to tools\/cli\/house-rules\.mjs/);
  assert.doesNotMatch(line('new'), /bin\/house-rules/);
});

test('sync moves the lock to the source commit even when no vendored file changed', () => {
  const project = gitProject();
  const sync = () =>
    syncProject(project);
  const lockPath = join(project, '.agents/house-rules.lock.json');

  sync();
  const synced = JSON.parse(readFileSync(lockPath, 'utf8'));
  writeFileSync(lockPath, JSON.stringify({ ...synced, commit: 'squashed-branch-tip' }));
  sync();

  assert.equal(JSON.parse(readFileSync(lockPath, 'utf8')).commit, synced.commit);
});

test('sync removes a file the previous lock lists and the source no longer has, and never vendors tests', () => {
  const project = gitProject();
  const sync = () =>
    syncProject(project);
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
  const home = freshHome();
  install(home, '--global');
  assert.ok(existsSync(join(home, '.claude/skills/handle/../../shared/references/output.md')));
  assert.ok(existsSync(join(home, '.agents/shared/scripts/plan-path.sh')));

  const project = gitProject();
  syncProject(project);
  assert.ok(existsSync(join(project, '.agents/shared/references/output.md')));
  assert.equal(readlinkSync(join(project, '.claude/shared')), '../.agents/shared');
  assert.equal(existsSync(join(project, '.agents/shared/scripts/fixtures')), false);
});

test('sync writes the house deny rules, replaces the ones it wrote, and keeps the project rules', () => {
  const project = gitProject();
  const sync = () => syncProject(project);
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

test('sync reports a new settings file as added, and an unknown flag changes nothing', () => {
  const project = gitProject();
  assert.match(syncProject(project), /added\s+\S+\.claude\/settings\.json/);

  const other = gitProject();
  const typo = cli(['sync', `--project=${other}`, '--dryrun']);
  assert.equal(typo.status, 1);
  assert.match(typo.stderr, /--dryrun/);
  assert.equal(existsSync(join(other, '.agents')), false);
});

test('sync stops before writing anything when the project settings are not JSON', () => {
  const project = gitProject();
  mkdirSync(join(project, '.claude'), { recursive: true });
  writeFileSync(join(project, '.claude/settings.json'), '{ "hooks": ');
  const result = cli(['sync', `--project=${project}`]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /settings\.json is not valid JSON/);
  assert.equal(existsSync(join(project, '.agents')), false);
});

test('status accepts bold fact rows, as the scripts that read the facts do', () => {
  const root = mkdtempSync(join(tmpdir(), 'house-rules-root-'));
  const project = join(root, 'org/repo');
  mkdirSync(join(project, '.agents'), { recursive: true });
  writeFileSync(join(project, '.agents/house-rules.lock.json'), JSON.stringify({ files: {} }));
  const rows = readFileSync(join(source, 'project/templates/AGENTS.md'), 'utf8').replace(/^\| ([A-Z][^|]*?) \|/gm, '| **$1** |');
  writeFileSync(join(project, 'AGENTS.md'), rows);
  const result = cli(['status', `--root=${root}`]);
  assert.doesNotMatch(result.stdout, /missing facts/);
});

test('sync removes a machine-only skill a project got from an earlier sync', () => {
  const project = gitProject();
  syncProject(project);
  const lockPath = join(project, '.agents/house-rules.lock.json');
  const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
  const vendored = '.agents/skills/retro/SKILL.md';
  mkdirSync(dirname(join(project, vendored)), { recursive: true });
  writeFileSync(join(project, vendored), readFileSync(join(source, 'skills/retro/SKILL.md')));
  writeFileSync(lockPath, JSON.stringify({ ...lock, files: { ...lock.files, [vendored]: 'abc' } }));

  syncProject(project);
  assert.equal(existsSync(join(project, '.agents/skills/retro')), false);
  assert.ok(existsSync(join(project, '.agents/skills/review/SKILL.md')));
});

test('sync --plugin drops the vendored capo skills and agents, keeps the project ones, and enables the plugin', () => {
  const project = gitProject();
  syncProject(project);
  const own = '.agents/skills/acme-deploy/SKILL.md';
  mkdirSync(dirname(join(project, own)), { recursive: true });
  writeFileSync(join(project, own), '---\nname: acme-deploy\n---\n');
  const settingsPath = join(project, '.claude/settings.json');
  const settings = JSON.parse(readFileSync(settingsPath, 'utf8'));
  writeFileSync(settingsPath, JSON.stringify({ ...settings, enabledPlugins: { 'capo@capo': false, 'other@market': true } }));

  ok(['sync', `--project=${project}`, '--plugin']);
  const lockPath = join(project, '.agents/house-rules.lock.json');
  const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
  assert.equal(lock.skills, 'plugin');
  assert.deepEqual(Object.keys(lock.files).filter((file) => file.startsWith('.agents/skills/') || file.startsWith('.claude/agents/')), []);
  assert.deepEqual(readdirSync(join(project, '.agents/skills')), ['acme-deploy']);
  assert.equal(existsSync(join(project, '.claude/agents')), false);
  assert.ok(existsSync(join(project, '.agents/hooks/guard-bash.sh')));
  assert.ok(existsSync(join(project, '.agents/shared/references/output.md')));

  const after = JSON.parse(readFileSync(settingsPath, 'utf8'));
  assert.deepEqual(after.enabledPlugins, { 'capo@capo': true, 'other@market': true });
  assert.deepEqual(after.extraKnownMarketplaces.capo, { source: { source: 'github', repo: 'MRdevX/capo' } });
  assert.ok(after.hooks.PreToolUse.length);

  assert.doesNotMatch(syncProject(project), /lock\.json|settings\.json|\.agents\/skills\//);
  assert.equal(JSON.parse(readFileSync(lockPath, 'utf8')).skills, 'plugin');
});

test('status flags a plugin enabled beside vendored skills and a plugin-mode project without it', () => {
  const root = mkdtempSync(join(tmpdir(), 'house-rules-root-'));
  const twice = join(root, 'org/twice');
  const off = join(root, 'org/off');
  const clean = join(root, 'org/clean');
  for (const project of [twice, off, clean]) {
    mkdirSync(project, { recursive: true });
    execFileSync('git', ['init', '--quiet'], { cwd: project });
  }
  syncProject(twice);
  ok(['sync', `--project=${off}`, '--plugin']);
  ok(['sync', `--project=${clean}`, '--plugin']);
  const enable = (project, value) => {
    const path = join(project, '.claude/settings.json');
    writeFileSync(path, JSON.stringify({ ...JSON.parse(readFileSync(path, 'utf8')), enabledPlugins: { 'capo@capo': value } }));
  };
  enable(twice, true);
  enable(off, false);

  const result = cli(['status', `--root=${root}`]);
  assert.equal(result.status, 0, result.stderr);
  const line = (repo) => result.stdout.split('\n').find((text) => text.includes(`org/${repo}`)) ?? '';
  assert.match(line('twice'), /load each skill twice; run sync/);
  assert.match(line('off'), /capo@capo is not enabled/);
  assert.doesNotMatch(line('clean'), /behind the source|loads twice|not enabled/);
});

test('a vendored sync gives Cursor the agents, links the skills for both tools and turns the plugin off', () => {
  const project = gitProject();
  syncProject(project);
  const lock = JSON.parse(readFileSync(join(project, '.agents/house-rules.lock.json'), 'utf8'));
  assert.deepEqual(readdirSync(join(project, '.cursor/agents')).sort(), [...agents].sort());
  assert.ok(Object.keys(lock.files).includes('.cursor/agents/meadow.md'));
  const meadow = readFileSync(join(project, '.cursor/agents/meadow.md'), 'utf8');
  assert.match(meadow, /\nreadonly: true\n---\n/);
  assert.doesNotMatch(meadow, /^(tools|disallowedTools|model|effort):/m);
  assert.doesNotMatch(readFileSync(join(project, '.cursor/agents/christopher.md'), 'utf8'), /readonly/);
  for (const skillLink of ['.claude/skills', '.cursor/skills']) assert.equal(readlinkSync(join(project, skillLink)), '../.agents/skills');
  const settings = JSON.parse(readFileSync(join(project, '.claude/settings.json'), 'utf8'));
  assert.equal(settings.enabledPlugins['capo@capo'], false);
  assert.doesNotMatch(syncProject(project), /\.cursor\/agents|settings\.json|lock\.json/);
});

test('sync --vendor leaves plugin mode, and --plugin with --vendor is refused', () => {
  const project = gitProject();
  ok(['sync', `--project=${project}`, '--plugin']);
  ok(['sync', `--project=${project}`, '--vendor']);
  const lock = JSON.parse(readFileSync(join(project, '.agents/house-rules.lock.json'), 'utf8'));
  assert.equal(lock.skills, undefined);
  assert.ok(existsSync(join(project, '.agents/skills', skills.find((name) => !machineSkills.includes(name)), 'SKILL.md')));
  assert.equal(JSON.parse(readFileSync(join(project, '.claude/settings.json'), 'utf8')).enabledPlugins['capo@capo'], false);
  assert.equal(cli(['sync', `--project=${project}`, '--plugin', '--vendor']).status, 1);
});

test('status is clean after a vendored sync and names a missing skill link and a stale Cursor agent', () => {
  const root = mkdtempSync(join(tmpdir(), 'house-rules-root-'));
  const project = join(root, 'org/app');
  mkdirSync(project, { recursive: true });
  execFileSync('git', ['init', '--quiet'], { cwd: project });
  syncProject(project);
  const line = () => cli(['status', `--root=${root}`]).stdout.split('\n').find((text) => text.includes('org/app')) ?? '';
  assert.doesNotMatch(line(), /skill links|behind the source|twice/);

  execFileSync('rm', [join(project, '.cursor/skills')]);
  writeFileSync(join(project, '.cursor/agents/meadow.md'), 'stale\n');
  assert.match(line(), /missing skill links: \.cursor\/skills; run sync/);
  assert.match(line(), /1 file\(s\) behind the source/);
});
