import { readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { isTestFile, legacyPrefixes, listAgents, listSkills, machineSkills, projectPaths, source, sourcePaths } from '../install-map.mjs';
import { filesUnder } from './fs.mjs';

export const skills = listSkills();
export const subagents = listAgents();
export const projectSkills = skills.filter((name) => !machineSkills.includes(name));
export const ownedName = (name) =>
  skills.includes(name) || subagents.includes(name) || legacyPrefixes.some((prefix) => name.startsWith(prefix));

export function vendoredCopies(project) {
  const to = (key, ...rest) => join(project, projectPaths[key], ...rest);
  const tree = (dir) => filesUnder(dir).filter((path) => !isTestFile(relative(source, path)));
  const { hooks, loop, shared, skills: skillsDir, agents } = sourcePaths;
  return [
    [sourcePaths.rules, to('rules')],
    [sourcePaths.cloudSessionStart, to('cloudSessionStart')],
    [sourcePaths.ticketFormat, to('ticketFormat')],
    ...readdirSync(hooks)
      .filter((name) => name.endsWith('.sh'))
      .map((script) => [join(hooks, script), to('hooks', script)]),
    ...tree(loop).map((file) => [file, to('loop', relative(loop, file))]),
    ...tree(shared).map((file) => [file, to('shared', relative(shared, file))]),
    ...projectSkills.flatMap((skill) => tree(join(skillsDir, skill))).map((file) => [file, to('skills', relative(skillsDir, file))]),
    ...subagents.map((subagent) => [join(agents, subagent), to('agents', subagent)]),
  ];
}
