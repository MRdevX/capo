import { existsSync, readdirSync, readFileSync, readlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { legacyNames, legacyPrefixes, machineSkills, source, sourcePaths } from '../install-map.mjs';
import { isSymlink, link } from '../lib/fs.mjs';
import { skills, subagents } from '../lib/inventory.mjs';

function removeRulesImport(path, { dryRun, report }) {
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

export function linksIntoSource(path) {
  const target = resolve(dirname(path), readlinkSync(path));
  return target.startsWith(`${source}/`) || !existsSync(target);
}

function pruneLinks(dir, keep, { dryRun, report }) {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    const renamed = legacyNames.includes(name) || legacyPrefixes.some((prefix) => name.startsWith(prefix));
    if (!(skills.includes(name) || subagents.includes(name) || renamed) || !isSymlink(path) || keep.includes(name) || !linksIntoSource(path)) continue;
    if (!dryRun) unlinkSync(path);
    report('removed', path, renamed ? 'renamed' : 'projects vendor this skill');
  }
}

export function install({ globalInstall, ...context }) {
  const home = homedir();
  const { dryRun, report } = context;
  removeRulesImport(join(home, '.claude/CLAUDE.md'), context);
  link(sourcePaths.rules, join(home, '.codex/AGENTS.md'), context);
  const wanted = globalInstall ? skills : machineSkills;
  for (const dir of [join(home, '.claude/skills'), join(home, '.agents/skills')]) {
    pruneLinks(dir, wanted, context);
    for (const skill of wanted) link(join(sourcePaths.skills, skill), join(dir, skill), context);
    const sharedLink = join(dirname(dir), 'shared');
    if (globalInstall) link(sourcePaths.shared, sharedLink, context);
    else if (isSymlink(sharedLink) && linksIntoSource(sharedLink)) {
      if (!dryRun) unlinkSync(sharedLink);
      report('removed', sharedLink, 'only a global install needs it');
    }
  }
  const agentLinks = join(home, '.claude/agents');
  pruneLinks(agentLinks, globalInstall ? subagents : [], context);
  if (globalInstall) for (const agent of subagents) link(join(sourcePaths.agents, agent), join(agentLinks, agent), context);
}
