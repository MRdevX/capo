import { readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { isTestFile, listAgents, listSkills, machineSkills, projectPaths, source, sourcePaths } from '../install-map.mjs';
import { filesUnder } from './fs.mjs';

export const skills = listSkills();
export const subagents = listAgents();
const projectSkills = skills.filter((name) => !machineSkills.includes(name));

// With the plugin enabled, a project takes everything but capo's skills, agents and the shared files they use (HR-0041).
export function vendoredCopies(project, { skills: withSkills = true } = {}) {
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
    ...(withSkills ? tree(shared) : []).map((file) => [file, to('shared', relative(shared, file))]),
    ...(withSkills ? projectSkills : []).flatMap((skill) => tree(join(skillsDir, skill))).map((file) => [file, to('skills', relative(skillsDir, file))]),
    ...(withSkills ? subagents : []).map((subagent) => [join(agents, subagent), to('agents', subagent)]),
  ];
}
