import { existsSync, readdirSync, readFileSync, readlinkSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { projectFacts, projectPaths, skillLinks } from '../install-map.mjs';
import { isSymlink, readJson, sha256 } from '../lib/fs.mjs';
import { copyIsCurrent, vendoredCopies } from '../lib/inventory.mjs';
import { missingHouseHooks } from '../settings-hooks.mjs';
import { missingHouseDenyRules } from '../settings-permissions.mjs';
import { capoPluginDisabled, capoPluginEnabled } from '../settings-plugin.mjs';
import { readSettings, usesPlugin } from './sync.mjs';

const AGENTS_MAX_LINES = 200;

function missingFacts(project) {
  const agentsFile = join(project, 'AGENTS.md');
  if (!existsSync(agentsFile)) return ['AGENTS.md'];
  const text = readFileSync(agentsFile, 'utf8');
  return projectFacts.filter((fact) => !new RegExp(`^\\|\\s*(\\*\\*)?${fact}(\\*\\*)?\\s*\\|`, 'm').test(text));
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
  const global = new Set(skillNames(join(homedir(), '.claude/skills')));
  return [
    ...brokenSkillLinks(join(project, projectPaths.skills)),
    ...local.filter((name) => global.has(name)).map((name) => `skill ${name} also installed globally`),
  ];
}

function missingSkillLinks(project) {
  const skills = join(project, projectPaths.skills);
  return skillLinks.filter((skillLink) => {
    const path = join(project, skillLink);
    return !isSymlink(path) || resolve(dirname(path), readlinkSync(path)) !== skills;
  });
}

function oldWrapper(project) {
  const wrapper = join(project, 'scripts/house-rules.mjs');
  if (!existsSync(wrapper)) return [];
  const text = readFileSync(wrapper, 'utf8');
  return text.includes('bin/house-rules.mjs') && !text.includes('tools/cli/house-rules.mjs')
    ? ['scripts/house-rules.mjs runs bin/house-rules.mjs; change it to tools/cli/house-rules.mjs']
    : [];
}

function projectsUnder(root) {
  return readdirSync(root, { withFileTypes: true })
    .filter((org) => org.isDirectory())
    .flatMap((org) =>
      readdirSync(join(root, org.name), { withFileTypes: true })
        .filter((repo) => repo.isDirectory())
        .map((repo) => join(root, org.name, repo.name)),
    )
    .filter((project) => existsSync(join(project, projectPaths.lock)));
}

function projectProblems(project) {
  const lock = readJson(join(project, projectPaths.lock));
  const edited = Object.entries(lock?.files ?? {}).filter(([file, hash]) => {
    const path = join(project, file);
    return !existsSync(path) || sha256(path) !== hash;
  });
  const plugin = usesPlugin(lock);
  const outdated = vendoredCopies(project, { skills: !plugin }).filter((copy) => !copyIsCurrent(copy));
  const missing = missingFacts(project);
  const { settings } = readSettings(project);
  const hooks = missingHouseHooks(settings);
  const denyRules = missingHouseDenyRules(settings);
  const pluginEnabled = capoPluginEnabled(settings);
  const links = plugin ? [] : missingSkillLinks(project);
  const agentsFile = join(project, 'AGENTS.md');
  const agentsLines = existsSync(agentsFile) ? readFileSync(agentsFile, 'utf8').split('\n').length : 0;
  return [
    outdated.length ? `${outdated.length} file(s) behind the source; run sync` : null,
    edited.length ? `${edited.length} vendored file(s) edited or missing` : null,
    missing.length ? `missing facts: ${missing.join(', ')}` : null,
    hooks.length ? `missing hooks: ${hooks.join(', ')}; run sync` : null,
    denyRules.length ? `missing ${denyRules.length} house deny rule(s); run sync` : null,
    !plugin && !capoPluginDisabled(settings) ? 'capo@capo is not turned off beside vendored skills, so Claude Code and Cursor load each skill twice; run sync' : null,
    links.length ? `missing skill links: ${links.join(', ')}; run sync` : null,
    plugin && !pluginEnabled ? 'synced for the plugin but capo@capo is not enabled; run sync' : null,
    agentsLines > AGENTS_MAX_LINES ? `AGENTS.md is ${agentsLines} lines; keep it under ${AGENTS_MAX_LINES}` : null,
    ...brokenSkills(project),
    ...oldWrapper(project),
  ].filter(Boolean);
}

export function status({ root, report }) {
  if (!existsSync(root)) {
    console.error(`house-rules status: no projects root at ${root}; pass --root=<dir> or set HOUSE_RULES_ROOT`);
    process.exit(1);
  }
  for (const dir of [join(homedir(), '.claude/skills'), join(homedir(), '.agents/skills')]) {
    const problems = brokenSkillLinks(dir);
    if (problems.length) report('drift', dir, problems.join('; '));
  }
  for (const project of projectsUnder(root)) {
    const problems = projectProblems(project);
    report(problems.length ? 'drift' : 'unchanged', project, problems.join('; '));
  }
}
