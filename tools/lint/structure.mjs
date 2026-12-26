#!/usr/bin/env node
// Checks this repo against the conventions in docs/conventions.md. Usage: structure.mjs
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, join, normalize, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isTestFile, projectFacts, source, sourcePaths } from '../cli/install-map.mjs';

const SKILL_KEYS = ['name', 'description', 'argument-hint', 'model', 'effort', 'context', 'disable-model-invocation'];
const AGENT_KEYS = ['name', 'description', 'tools', 'disallowedTools', 'model', 'effort', 'maxTurns', 'skills', 'color'];
const SKILL_JOBS = ['Day', 'Ticket', 'Plan', 'Build', 'Review', 'PR', 'CI', 'Debug', 'Verify', 'Queue', 'Setup'];
const AGENT_ROLES = ['Standards review', 'Spec review', 'Security review', 'Skeptic', 'Evidence', 'Implementer', 'Ticket refiner', 'Ticket sizer', 'Investigator', 'Maintainer'];
const SKILL_ENTRIES = ['SKILL.md', 'references', 'scripts', 'assets'];
const SKILL_MAX_LINES = 250;
const CODE_MAX_LINES = 400;
const RUNS_UNASKED = { paths: ['hooks', 'monitors', '.mcp.json', '.lsp.json'], keys: ['hooks', 'mcpServers', 'lspServers', 'monitors'] };
const DIRECTORY_MAX_BYTES = 256 * 1024;
const DIRECTORY_MAX_FILES = 512;
const IMAGE = /\.(png|jpe?g|gif|webp|ico|svg)$/;
const isCode = (file) => /\.(mjs|sh|py|jq)$/.test(file) && !isTestFile(file);
const READ_BY_AGENTS = /^(skills|agents|shared|project)\/|^house-rules\.md$/;
const VENDORED_ONLY_LINK = /^\.\.\/\.\.\/(\.agents|docs\/agent)\//;

const withoutFences = (text) => text.replace(/^```[\s\S]*?^```/gm, '');
const withoutCode = (text) => withoutFences(text).replace(/`[^`\n]*`/g, '');
const headings = (text, level) =>
  withoutFences(text)
    .split('\n')
    .filter((line) => line.startsWith(`${'#'.repeat(level)} `))
    .map((line) => line.slice(level + 1));

function frontmatter(text) {
  const [, block = '', body = ''] = text.split(/^---\n/m);
  const keys = block.split('\n').filter((line) => /^[A-Za-z][\w-]*:/.test(line));
  return { keys: keys.map((line) => line.split(':')[0]), lines: keys, body };
}

function frontmatterProblems(text, allowed, name) {
  const { keys, lines } = frontmatter(text);
  const value = (key) => lines.find((line) => line.startsWith(`${key}:`))?.slice(key.length + 1).trim();
  const expected = allowed.filter((key) => keys.includes(key));
  return [
    ...keys.filter((key) => !allowed.includes(key)).map((key) => `unknown frontmatter key \`${key}\``),
    keys.join() === expected.join() ? null : `frontmatter order is ${keys.join(', ')}; want ${expected.join(', ')}`,
    value('name') === name ? null : `frontmatter name \`${value('name')}\` is not \`${name}\``,
    value('description') === '>-' ? null : 'description is not a folded `>-` block',
    !keys.includes('argument-hint') || /^".*"$/.test(value('argument-hint')) ? null : 'argument-hint is not double-quoted',
  ].filter(Boolean);
}

export function labelProblems(text, labels) {
  const first = /^description: >-\n\s+(.*)$/m.exec(text)?.[1] ?? '';
  return labels.some((label) => first.startsWith(`${label}: `)) ? [] : [`description does not start with a job label (${labels.join(', ')})`];
}

export function triggerProblems(text) {
  const description = /^description: >-\n((?:\s+.*\n)+)/m.exec(text)?.[1].replace(/\s+/g, ' ') ?? '';
  return description.includes('Use when ') ? [] : ['description has no `Use when ...` clause'];
}

function headingProblems(text, banned) {
  const h2 = headings(text, 2);
  const numbers = h2.map((title) => /^(\d+)\. /.exec(title)?.[1]).filter(Boolean).map(Number);
  const consecutive = numbers.every((n, i) => i === 0 || n === numbers[i - 1] + 1);
  return [
    ...h2.filter((title) => banned.wrong.includes(title)).map((title) => `section \`## ${title}\` should be \`## ${banned.want}\``),
    consecutive ? null : `numbered sections are not consecutive: ${numbers.join(', ')}`,
  ].filter(Boolean);
}

export function skillProblems(dir) {
  const file = join(dir, 'SKILL.md');
  if (!existsSync(file)) return ['no SKILL.md'];
  const text = readFileSync(file, 'utf8');
  const { body } = frontmatter(text);
  return [
    ...readdirSync(dir).filter((entry) => !SKILL_ENTRIES.includes(entry)).map((entry) => `\`${entry}\` at the skill root; move it into references/, scripts/ or assets/`),
    ...frontmatterProblems(text, SKILL_KEYS, basename(dir)),
    ...triggerProblems(text),
    headings(body, 1).length ? 'has an H1; the frontmatter name is the title' : null,
    ...headingProblems(body, { wrong: ['Return', 'Output', 'Hand back', 'Hand off'], want: 'Report' }),
    text.split('\n').length > SKILL_MAX_LINES ? `SKILL.md is over ${SKILL_MAX_LINES} lines; move detail into references/` : null,
  ].filter(Boolean);
}

export function agentProblems(file) {
  const text = readFileSync(file, 'utf8');
  return [
    ...frontmatterProblems(text, AGENT_KEYS, basename(file, '.md')),
    ...headingProblems(frontmatter(text).body, { wrong: ['Report', 'Output'], want: 'Return' }),
  ];
}

export function linkProblems(file, text, root) {
  const from = relative(root, file);
  const owner = /^skills\/([^/]+)\//.exec(from)?.[1];
  const problems = [];
  for (const [, target] of withoutCode(text).matchAll(/\[[^\]]+\]\(([^)\s]+)\)/g)) {
    const path = target.split('#')[0];
    if (!path || /^[a-z]+:/.test(path) || path.includes('<') || VENDORED_ONLY_LINK.test(path)) continue;
    const resolved = normalize(join(dirname(file), path));
    if (!existsSync(resolved)) problems.push(`link to \`${target}\` does not resolve`);
    const other = /^skills\/([^/]+)\//.exec(relative(root, resolved))?.[1];
    if (owner && other && other !== owner) problems.push(`links into the \`${other}\` skill (\`${target}\`); a file two skills use belongs in shared/`);
    if (/^shared\//.test(from) && /^skills\//.test(relative(root, resolved))) problems.push(`link to \`${target}\` points into a skill, which a project synced for the plugin does not have; link the public URL instead`);
    if (/^(skills|shared)\//.test(from) && !/^(skills|shared)\//.test(relative(root, resolved))) problems.push(`link to \`${target}\` leaves the files sync copies; link the public URL instead`);
  }
  return problems;
}

export function wordingProblems(text) {
  return [
    /skill's `(references|scripts)\//.test(text) ? 'cites a file in prose; use a relative link' : null,
    /<(?!shared>)[a-z][a-z-]*>\/(?:scripts|references|assets)\//.test(text) ? 'uses a `<skill>/` placeholder; use a relative link, or `<shared>/` in a fenced command' : null,
    /\b(?!(?:ABC|AREA|HR|DR|TEAM)-)[A-Z][A-Z0-9]+-\d+\b/.test(text) ? 'example ticket id is not `ABC-123`' : null,
    /\bADRs?\b/.test(text) ? 'says ADR; the term is decision record' : null,
  ].filter(Boolean);
}

export function conflictProblems(text) {
  return text.split('\n').flatMap((line, i) => (/^(<{7}|\|{7}|>{7})( |\r?$)/.test(line) ? [`line ${i + 1} is a leftover merge-conflict marker`] : []));
}

const GIT_LOOKUP = /rev-parse[^\n]*--git-common-dir|gh repo view --json owner/;
const OWN_GIT_LOOKUP = ['shared/scripts/lib/git.sh', 'project/hooks/post-compact.sh'];

export function scriptProblems(file, text, root) {
  const [shebang, second = ''] = text.split('\n');
  const path = relative(root, file);
  const zsh = path.startsWith('user/hooks/');
  const sourced = path.includes('/lib/');
  return [
    /^[a-z0-9]+(-[a-z0-9]+)*\.sh$/.test(basename(file)) ? null : 'file name is not kebab-case',
    GIT_LOOKUP.test(text) && !OWN_GIT_LOOKUP.includes(path) ? 'looks up the main checkout or owner itself; use shared/scripts/lib/git.sh' : null,
    shebang === '#!/usr/bin/env bash' || (zsh && shebang === '#!/bin/zsh') ? null : `shebang is \`${shebang}\`; want \`#!/usr/bin/env bash\``,
    second.startsWith('#') ? null : 'line 2 is not a comment saying what the script does',
    zsh || sourced || /^set -e?uo pipefail$/m.test(text) ? null : 'no `set -euo pipefail` (or `set -uo pipefail` for a hook that fails open)',
  ].filter(Boolean);
}

export function loopScriptProblems(text) {
  return text.includes("from './lib/cli.mjs'") ? [] : ['does not import ./lib/cli.mjs, so it prints and fails differently from the other loop scripts'];
}

export function versionProblems(root) {
  const version = (path) => JSON.parse(readFileSync(join(root, path), 'utf8')).version;
  const [plugin, pkg] = [version('.claude-plugin/plugin.json'), version('package.json')];
  return plugin === pkg ? [] : [`.claude-plugin/plugin.json is ${plugin} and package.json is ${pkg}; they must match`];
}

function factRows(text, heading) {
  const lines = text.slice(text.indexOf(heading)).split('\n');
  const start = lines.findIndex((line) => line.startsWith('|'));
  const end = lines.findIndex((line, i) => i > start && !line.startsWith('|'));
  return lines.slice(start + 2, end).map((line) => line.split('|')[1].trim());
}

function tracked(root, pattern) {
  return execFileSync('git', ['ls-files', '-co', '--exclude-standard', pattern], { cwd: root, encoding: 'utf8' })
    .split('\n')
    .filter((file) => file && existsSync(join(root, file)) && !lstatSync(join(root, file)).isSymbolicLink());
}

export function layoutProblems(root) {
  const manifest = join(root, '.claude-plugin/plugin.json');
  const keys = existsSync(manifest) ? Object.keys(JSON.parse(readFileSync(manifest, 'utf8'))) : [];
  return [
    existsSync(join(root, 'bin')) ? 'top-level `bin/` folder; claude.ai and Cowork refuse the plugin (HR-0028)' : null,
    ...RUNS_UNASKED.paths.filter((path) => existsSync(join(root, path))).map((path) => `top-level \`${path}\`; the plugin turns on nothing unasked (HR-0031)`),
    ...RUNS_UNASKED.keys.filter((key) => keys.includes(key)).map((key) => `.claude-plugin/plugin.json has \`${key}\`; the plugin turns on nothing unasked (HR-0031)`),
  ].filter(Boolean);
}

export function directoryProblems(root, files) {
  const binary = (file) => !IMAGE.test(file) && readFileSync(join(root, file)).subarray(0, 8000).includes(0);
  return [
    files.length > DIRECTORY_MAX_FILES ? `${files.length} files; the plugin directory takes ${DIRECTORY_MAX_FILES} (HR-0031)` : null,
    ...files.filter((file) => statSync(join(root, file)).size > DIRECTORY_MAX_BYTES).map((file) => `${file}: over 256 KiB; the plugin directory refuses it (HR-0031)`),
    ...files.filter(binary).map((file) => `${file}: a binary that is not an image; the plugin directory holds it for a reviewer (HR-0031)`),
  ].filter(Boolean);
}

export function repoProblems(root = source) {
  const at = (path) => join(root, path);
  const read = (path) => readFileSync(at(path), 'utf8');
  const report = (path, problems) => problems.map((problem) => `${path}: ${problem}`);
  const docs = tracked(root, '*.md').filter((file) => !/^docs\/decisions\/\d/.test(file) && !file.includes('/fixtures/'));
  const facts = (path, heading) => {
    const rows = factRows(read(path), heading);
    return rows.join() === projectFacts.join() ? [] : [`Project facts are ${rows.join(', ')}; install-map.mjs lists ${projectFacts.join(', ')}`];
  };
  return [
    ...layoutProblems(root),
    ...directoryProblems(root, tracked(root, '*')),
    ...versionProblems(root),
    ...tracked(root, '*').filter((file) => !IMAGE.test(file)).flatMap((file) => report(file, conflictProblems(read(file)))),
    ...tracked(root, 'project/loop/*.mjs').filter((file) => dirname(file) === 'project/loop' && !isTestFile(file)).flatMap((file) => report(file, loopScriptProblems(read(file)))),
    ...readdirSync(sourcePaths.skills).flatMap((name) => report(`skills/${name}`, [...skillProblems(join(sourcePaths.skills, name)), ...labelProblems(read(`skills/${name}/SKILL.md`), SKILL_JOBS)])),
    ...readdirSync(sourcePaths.agents).flatMap((name) => report(`agents/${name}`, [...agentProblems(join(sourcePaths.agents, name)), ...labelProblems(read(`agents/${name}`), AGENT_ROLES)])),
    ...docs.flatMap((file) => report(file, linkProblems(at(file), read(file), root))),
    ...docs.filter((file) => READ_BY_AGENTS.test(file)).flatMap((file) => report(file, wordingProblems(read(file)))),
    ...tracked(root, '*.sh').flatMap((file) => report(file, scriptProblems(at(file), read(file), root))),
    ...tracked(root, '*').filter(isCode).flatMap((file) => report(file, read(file).split('\n').length > CODE_MAX_LINES ? [`over ${CODE_MAX_LINES} lines; split it by responsibility`] : [])),
    ...report('house-rules.md', facts('house-rules.md', '## 9. Project facts')),
    ...report('project/templates/AGENTS.md', facts('project/templates/AGENTS.md', '## Project facts')),
  ];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const problems = repoProblems();
  for (const problem of problems) console.error(problem);
  console.log(problems.length ? `structure: ${problems.length} problem(s)` : 'structure: ok');
  process.exit(problems.length ? 1 : 0);
}
