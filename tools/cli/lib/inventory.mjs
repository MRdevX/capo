import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { isTestFile, listAgents, listSkills, machineSkills, projectPaths, source, sourcePaths } from '../install-map.mjs';
import { cursorAgent } from './cursor-agent.mjs';
import { filesUnder, hashOf, sha256 } from './fs.mjs';

export const skills = listSkills();
export const subagents = listAgents();
const projectSkills = skills.filter((name) => !machineSkills.includes(name));

// With the plugin enabled, a project takes everything but capo's skills and agents (HR-0040).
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
    ...tree(shared).map((file) => [file, to('shared', relative(shared, file))]),
    ...(withSkills ? projectSkills : []).flatMap((skill) => tree(join(skillsDir, skill))).map((file) => [file, to('skills', relative(skillsDir, file))]),
    ...(withSkills ? subagents : []).map((subagent) => [join(agents, subagent), to('agents', subagent)]),
    ...(withSkills ? subagents : []).map((subagent) => [join(agents, subagent), to('cursorAgents', subagent), cursorAgent]),
  ];
}

// What a copy holds in the project: the source file, or the source rendered for another tool.
export const copyContent = ([from, , render]) => (render ? render(readFileSync(from, 'utf8')) : readFileSync(from));
export const expectedHash = ([from, to, render]) => (render ? hashOf(copyContent([from, to, render])) : sha256(from));
export const copyIsCurrent = (copy) => existsSync(copy[1]) && sha256(copy[1]) === expectedHash(copy);
