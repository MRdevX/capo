#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { isTestFile, legacyNames, legacyPrefixes, projectFacts, projectPaths, source, sourcePaths } from './install-map.mjs';
import { mergeHouseHooks, missingHouseHooks } from './settings-hooks.mjs';
import { mergeHouseDenyRules, missingHouseDenyRules } from './settings-permissions.mjs';

const { rules: rulesFile, skills: skillsDir, agents: agentsDir, hooks: hooksDir, loop: loopDir, shared: sharedDir } = sourcePaths;
const hookScripts = readdirSync(hooksDir).filter((name) => name.endsWith('.sh'));
const skills = readdirSync(skillsDir).filter((name) => existsSync(join(skillsDir, name, 'SKILL.md')));
const subagents = readdirSync(agentsDir).filter((name) => name.endsWith('.md'));
const globalSkills = skills.filter((name) => name === 'onboard');
const projectSkills = skills.filter((name) => !globalSkills.includes(name));
const ownedName = (name) =>
  skills.includes(name) || subagents.includes(name) || legacyPrefixes.some((prefix) => name.startsWith(prefix));

const [command, ...rest] = process.argv.slice(2);
const flags = new Set(rest.filter((arg) => arg.startsWith('--')));
const dryRun = flags.has('--dry-run');
const globalInstall = flags.has('--global');
const home = homedir();
const results = [];
const report = (status, path, detail = '') => results.push({ status, path, detail });

function isSymlink(path) {
  try {
    return lstatSync(path).isSymbolicLink();
  } catch {
    return false;
  }
}

function link(target, path, { relativeTarget = false } = {}) {
  const linked = isSymlink(path);
  if (linked && resolve(dirname(path), readlinkSync(path)) === target) {
    return report('unchanged', path);
  }
  if (!linked && existsSync(path)) {
    return report('refused', path, 'exists and is not a symlink; move it away and rerun');
  }
  if (!dryRun) {
    if (linked) unlinkSync(path);
    mkdirSync(dirname(path), { recursive: true });
    symlinkSync(relativeTarget ? relative(dirname(path), target) : target, path);
  }
  report(linked ? 'relinked' : 'linked', path, target);
}

function removeRulesImport(path) {
  if (!existsSync(path)) return;
  const current = readFileSync(path, 'utf8');
  const next = current
    .split('\n')
    .filter((line) => !/^@.*house-rules\.md$/.test(line.trim()))
    .join('\n');
  if (next === current) return report('unchanged', path);
  if (!dryRun) writeFileSync(path, next);
  report('updated', path, 'removed the global rules import; projects import their vendored copy');
}

function linksIntoSource(path) {
  const target = resolve(dirname(path), readlinkSync(path));
  return target.startsWith(`${source}/`) || !existsSync(target);
}

function pruneSkillLinks(dir, keep) {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    const renamed = legacyNames.includes(name) || legacyPrefixes.some((prefix) => name.startsWith(prefix));
    if (!(ownedName(name) || renamed) || !isSymlink(path) || keep.includes(name) || !linksIntoSource(path)) continue;
    if (!dryRun) unlinkSync(path);
    report('removed', path, renamed ? 'renamed' : 'projects vendor this skill');
  }
}

function install() {
  removeRulesImport(join(home, '.claude/CLAUDE.md'));
  link(rulesFile, join(home, '.codex/AGENTS.md'));
  const wanted = globalInstall ? skills : globalSkills;
  for (const dir of [join(home, '.claude/skills'), join(home, '.agents/skills')]) {
    pruneSkillLinks(dir, wanted);
    for (const skill of wanted) link(join(skillsDir, skill), join(dir, skill));
    const sharedLink = join(dirname(dir), 'shared');
    if (globalInstall) link(sharedDir, sharedLink);
    else if (isSymlink(sharedLink) && linksIntoSource(sharedLink)) {
      if (!dryRun) unlinkSync(sharedLink);
      report('removed', sharedLink, 'only a global install needs it');
    }
  }
  const agentLinks = join(home, '.claude/agents');
  pruneSkillLinks(agentLinks, globalInstall ? subagents : []);
  if (globalInstall) for (const agent of subagents) link(join(agentsDir, agent), join(agentLinks, agent));
}

function filesUnder(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? filesUnder(path) : [path];
  });
}

function sha256(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function sourceCommit() {
  const git = (...args) => execFileSync('git', args, { cwd: source, encoding: 'utf8' }).trim();
  const commit = git('rev-parse', 'HEAD');
  return git('status', '--porcelain') ? `${commit}-dirty` : commit;
}

function removeStale(dir, current) {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    if (!ownedName(name) || current.includes(name)) continue;
    if (!dryRun) rmSync(join(dir, name), { recursive: true });
    report('removed', join(dir, name));
  }
}

function vendoredCopies(project) {
  const to = (key, ...rest) => join(project, projectPaths[key], ...rest);
  const tree = (dir) => filesUnder(dir).filter((path) => !isTestFile(relative(source, path)));
  return [
    [rulesFile, to('rules')],
    [sourcePaths.cloudSessionStart, to('cloudSessionStart')],
    [sourcePaths.ticketFormat, to('ticketFormat')],
    ...hookScripts.map((script) => [join(hooksDir, script), to('hooks', script)]),
    ...tree(loopDir).map((file) => [file, to('loop', relative(loopDir, file))]),
    ...tree(sharedDir).map((file) => [file, to('shared', relative(sharedDir, file))]),
    ...projectSkills.flatMap((skill) => tree(join(skillsDir, skill))).map((file) => [file, to('skills', relative(skillsDir, file))]),
    ...subagents.map((subagent) => [join(agentsDir, subagent), to('agents', subagent)]),
  ];
}

function readSettings(project) {
  const path = join(project, projectPaths.settings);
  return { path, settings: existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {} };
}

function syncSettings(project, writtenDenyRules) {
  const { path, settings } = readSettings(project);
  const { settings: merged, written } = mergeHouseDenyRules(mergeHouseHooks(settings), writtenDenyRules);
  if (JSON.stringify(merged) === JSON.stringify(settings)) {
    report('unchanged', path);
    return written;
  }
  if (!dryRun) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, `${JSON.stringify(merged, null, 2)}\n`);
  }
  report(existsSync(path) ? 'updated' : 'added', path, 'house hooks and deny rules');
  return written;
}

function sync() {
  const projectFlag = rest.find((arg) => arg.startsWith('--project='));
  const project = resolve(projectFlag ? projectFlag.slice('--project='.length) : process.cwd());
  const lockPath = join(project, projectPaths.lock);
  const previous = existsSync(lockPath) ? JSON.parse(readFileSync(lockPath, 'utf8')) : null;

  removeStale(join(project, projectPaths.skills), projectSkills);
  removeStale(join(project, projectPaths.agents), subagents);

  const copies = vendoredCopies(project);
  const wanted = new Set(copies.map(([, to]) => relative(project, to)));
  for (const file of Object.keys(previous?.files ?? {}).filter((file) => !wanted.has(file))) {
    const path = join(project, file);
    if (!existsSync(path)) continue;
    if (!dryRun) {
      rmSync(path);
      for (let dir = dirname(path); dir !== project && !readdirSync(dir).length; dir = dirname(dir)) rmSync(dir, { recursive: true });
    }
    report('removed', path, 'no longer part of house-rules');
  }
  const files = {};
  for (const [from, to] of copies) {
    const hash = sha256(from);
    const existed = existsSync(to);
    files[relative(project, to)] = hash;
    if (existed && sha256(to) === hash) {
      report('unchanged', to);
      continue;
    }
    if (!dryRun) {
      mkdirSync(dirname(to), { recursive: true });
      cpSync(from, to);
    }
    report(existed ? 'updated' : 'added', to);
  }

  // Subagents live in .claude/agents and cite ../shared, so .claude needs the folder beside them.
  link(join(project, projectPaths.shared), join(project, projectPaths.sharedLink), { relativeTarget: true });
  const denyRules = syncSettings(project, previous?.denyRules);

  const lock = { source: 'github.com/MRdevX/capo', commit: sourceCommit(), files, denyRules };
  const same =
    previous?.commit === lock.commit &&
    JSON.stringify(previous?.files) === JSON.stringify(files) &&
    JSON.stringify(previous?.denyRules) === JSON.stringify(denyRules);
  if (same) return report('unchanged', lockPath);
  if (!dryRun) writeFileSync(lockPath, `${JSON.stringify(lock, null, 2)}\n`);
  report(previous ? 'updated' : 'added', lockPath, lock.commit);
}

function missingFacts(project) {
  const agentsFile = join(project, 'AGENTS.md');
  if (!existsSync(agentsFile)) return ['AGENTS.md'];
  const text = readFileSync(agentsFile, 'utf8');
  return projectFacts.filter((fact) => !new RegExp(`^\\|\\s*${fact}\\s*\\|`, 'm').test(text));
}

function brokenSkillLinks(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => isSymlink(join(dir, name)) && !existsSync(join(dir, name)))
    .map((name) => `dangling skill link: ${name}`);
}

function skillNames(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((name) => existsSync(join(dir, name, 'SKILL.md')));
}

function brokenSkills(project) {
  const local = skillNames(join(project, projectPaths.skills));
  const global = new Set(skillNames(join(home, '.claude/skills')));
  return [
    ...brokenSkillLinks(join(project, projectPaths.skills)),
    ...local.filter((name) => global.has(name)).map((name) => `skill ${name} also installed globally`),
  ];
}

function oldWrapper(project) {
  const wrapper = join(project, 'scripts/house-rules.mjs');
  if (!existsSync(wrapper)) return [];
  const text = readFileSync(wrapper, 'utf8');
  return text.includes('bin/house-rules.mjs') && !text.includes('tools/cli/house-rules.mjs')
    ? ['scripts/house-rules.mjs runs bin/house-rules.mjs; change it to tools/cli/house-rules.mjs']
    : [];
}

function status() {
  const rootFlag = rest.find((arg) => arg.startsWith('--root='));
  const root = resolve(
    rootFlag ? rootFlag.slice('--root='.length) : (process.env.HOUSE_RULES_ROOT ?? dirname(dirname(source))),
  );
  if (!existsSync(root)) {
    console.error(`house-rules status: no projects root at ${root}; pass --root=<dir> or set HOUSE_RULES_ROOT`);
    process.exit(1);
  }
  const projects = readdirSync(root, { withFileTypes: true })
    .filter((org) => org.isDirectory())
    .flatMap((org) =>
      readdirSync(join(root, org.name), { withFileTypes: true })
        .filter((repo) => repo.isDirectory())
        .map((repo) => join(root, org.name, repo.name)),
    )
    .filter((project) => existsSync(join(project, projectPaths.lock)));

  for (const dir of [join(home, '.claude/skills'), join(home, '.agents/skills')]) {
    const problems = brokenSkillLinks(dir);
    if (problems.length) report('drift', dir, problems.join('; '));
  }

  for (const project of projects) {
    const lock = JSON.parse(readFileSync(join(project, projectPaths.lock), 'utf8'));
    const edited = Object.entries(lock.files).filter(([file, hash]) => {
      const path = join(project, file);
      return !existsSync(path) || sha256(path) !== hash;
    });
    const outdated = vendoredCopies(project).filter(
      ([from, to]) => !existsSync(to) || sha256(from) !== sha256(to),
    );
    const missing = missingFacts(project);
    const { settings } = readSettings(project);
    const hooks = missingHouseHooks(settings);
    const denyRules = missingHouseDenyRules(settings);
    const agentsLines = existsSync(join(project, 'AGENTS.md'))
      ? readFileSync(join(project, 'AGENTS.md'), 'utf8').split('\n').length
      : 0;
    const problems = [
      outdated.length ? `${outdated.length} file(s) behind the source; run sync` : null,
      edited.length ? `${edited.length} vendored file(s) edited or missing` : null,
      missing.length ? `missing facts: ${missing.join(', ')}` : null,
      hooks.length ? `missing hooks: ${hooks.join(', ')}; run sync` : null,
      denyRules.length ? `missing ${denyRules.length} house deny rule(s); run sync` : null,
      agentsLines > 200 ? `AGENTS.md is ${agentsLines} lines; keep it under 200` : null,
      ...brokenSkills(project),
      ...oldWrapper(project),
    ].filter(Boolean);
    report(problems.length ? 'drift' : 'unchanged', project, problems.join('; '));
  }
}

const commands = { install, sync, status };
if (!commands[command]) {
  console.error(
    'Usage: house-rules <install|sync|status> [--dry-run] [--global] [--project=<dir>] [--root=<dir>]',
  );
  process.exit(1);
}

commands[command]();

console.log(`${dryRun ? '[dry run] ' : ''}house-rules ${command} from ${source}`);
for (const { status, path, detail } of results) {
  if (status === 'unchanged') continue;
  console.log(`  ${status.padEnd(9)} ${path.replace(home, '~')}${detail ? `  ${detail}` : ''}`);
}
const unchanged = results.filter((r) => r.status === 'unchanged').length;
if (unchanged) console.log(`  ${unchanged} unchanged`);

if (results.some((r) => r.status === 'refused')) process.exit(1);
