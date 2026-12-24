// Where each folder of this repo lives and where it lands in a project; nothing else hard-codes a path.
import { existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const source = dirname(dirname(dirname(fileURLToPath(import.meta.url))));

export const sourcePaths = {
  rules: join(source, 'house-rules.md'),
  readme: join(source, 'README.md'),
  skills: join(source, 'skills'),
  agents: join(source, 'agents'),
  hooks: join(source, 'project/hooks'),
  loop: join(source, 'project/loop'),
  cloudSessionStart: join(source, 'project/cloud-session-start.sh'),
  ticketFormat: join(source, 'project/ticket-format.md'),
  shared: join(source, 'shared'),
};

export const listSkills = () => readdirSync(sourcePaths.skills).filter((name) => existsSync(join(sourcePaths.skills, name, 'SKILL.md')));
export const listAgents = () => readdirSync(sourcePaths.agents).filter((name) => name.endsWith('.md'));

// The plugin a project enables with `sync --plugin` in place of vendored skills and agents.
export const capoPlugin = 'capo@capo';
export const capoMarketplace = { capo: { source: { source: 'github', repo: 'MRdevX/capo' } } };

// Skills a machine gets from `install` and projects never get from `sync`.
export const machineSkills = ['onboard', 'retro'];

export const projectPaths = {
  rules: '.agents/house-rules.md',
  skills: '.agents/skills',
  shared: '.agents/shared',
  sharedLink: '.claude/shared',
  agents: '.claude/agents',
  cursorAgents: '.cursor/agents',
  hooks: '.agents/hooks',
  loop: '.agents/loop',
  cloudSessionStart: '.agents/cloud-session-start.sh',
  ticketFormat: '.agents/ticket-format.md',
  lock: '.agents/house-rules.lock.json',
  settings: '.claude/settings.json',
};

// Claude Code reads skills only from .claude/skills; Cursor also reads .cursor/skills (HR-0042).
export const skillLinks = ['.claude/skills', '.cursor/skills'];

// Prefixes of skill and agent names from before the crew names (HR-0017). Copies and links with
// these names are still ours, so install and sync remove them.
export const legacyPrefixes = ['mr-', 'house-'];

// Skill names from before the plain names (HR-0018). install removes links with these names.
// sync needs no list: it removes what the project's lock file says it copied.
export const legacyNames = ['fetch', 'scout', 'probe', 'vet', 'deliver', 'rescue', 'roundup'];

export const isTestFile = (path) => /\.test\.[a-z]+$/.test(path) || /(^|\/)(tests|fixtures)\//.test(path);

export const projectFacts = [
  'Gate',
  'Issue reference',
  'Extra PR sections',
  'Endpoint sources',
  'Slice layout',
  'Decision records',
  'Stack doc',
  'Devices',
  'Cleanup',
  'Ticket loop',
];
