#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { source as root, sourcePaths } from './install-map.mjs';

const START = '<!-- index:start -->';
const END = '<!-- index:end -->';

function purpose(text) {
  const lines = text.split('---')[1].split('\n');
  const at = lines.findIndex((line) => line.startsWith('description:'));
  let end = at + 1;
  while (end < lines.length && /^\s/.test(lines[end])) end += 1;
  const full = lines.slice(at, end).join(' ').replace(/^description:\s*(>-)?/, '').replace(/\s+/g, ' ').trim();
  const [, job = '', rest = full] = /^([A-Z][A-Za-z ]*): (.*)$/.exec(full) ?? [];
  const summary = rest.split(/ Use (?:when|from|for|before) |\. (?=[A-Z])| - |: /)[0].replace(/\.$/, '').replaceAll('|', '/').replaceAll('<', '&lt;');
  return { job, summary };
}

function count(dir, label) {
  if (!existsSync(dir)) return [];
  const n = readdirSync(dir, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).length;
  return n ? [`${n} ${label}`] : [];
}

export function render() {
  const skills = readdirSync(sourcePaths.skills).filter((name) => existsSync(join(sourcePaths.skills, name, 'SKILL.md'))).sort();
  const agents = readdirSync(sourcePaths.agents).filter((name) => name.endsWith('.md')).sort();
  const entries = [
    ...skills.map((name) => ({ name, kind: 'skill', path: `skills/${name}/SKILL.md`, dir: join(root, 'skills', name) })),
    ...agents.map((file) => ({ name: file.replace(/\.md$/, ''), kind: 'agent', path: `agents/${file}` })),
  ].map((entry) => ({ ...entry, text: readFileSync(join(root, entry.path), 'utf8') }));
  const rows = entries.map((entry) => {
    const mention = new RegExp(`(?<=[\`/])${entry.name}(?![\\w-])`);
    const usedBy = entries.filter((other) => other !== entry && mention.test(other.text)).map((other) => other.name);
    const bundled = entry.dir ? [...count(join(entry.dir, 'references'), 'references'), ...count(join(entry.dir, 'scripts'), 'scripts')] : [];
    const { job, summary } = purpose(entry.text);
    return `| [\`${entry.name}\`](${entry.path}) | ${entry.kind} | ${job} | ${summary} | ${usedBy.join(', ')} | ${bundled.join(', ')} |`;
  });
  return [START, '| Name | Kind | Job | What it does | Mentioned by | Bundled |', '| --- | --- | --- | --- | --- | --- |', ...rows, END].join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = sourcePaths.readme;
  const readme = readFileSync(file, 'utf8');
  const next = readme.slice(0, readme.indexOf(START)) + render() + readme.slice(readme.indexOf(END) + END.length);
  if (process.argv.includes('--write')) writeFileSync(file, next);
  else process.stdout.write(`${render()}\n`);
}
