#!/usr/bin/env node
import { homedir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { install } from './commands/install.mjs';
import { status } from './commands/status.mjs';
import { sync } from './commands/sync.mjs';
import { source } from './install-map.mjs';

const USAGE = 'Usage: house-rules <install|sync|status> [--dry-run] [--global] [--project=<dir>] [--root=<dir>]';

const [command, ...rest] = process.argv.slice(2);
const flags = new Set(rest.filter((arg) => arg.startsWith('--')));
const valueOf = (name) => rest.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
const dryRun = flags.has('--dry-run');
const results = [];
const report = (status, path, detail = '') => results.push({ status, path, detail });
const context = { dryRun, report };

const commands = {
  install: () => install({ ...context, globalInstall: flags.has('--global') }),
  sync: () => sync({ ...context, project: resolve(valueOf('project') ?? process.cwd()) }),
  status: () => status({ ...context, root: resolve(valueOf('root') ?? process.env.HOUSE_RULES_ROOT ?? dirname(dirname(source))) }),
};
if (!commands[command]) {
  console.error(USAGE);
  process.exit(1);
}
commands[command]();

const home = homedir();
console.log(`${dryRun ? '[dry run] ' : ''}house-rules ${command} from ${source}`);
for (const { status: state, path, detail } of results) {
  if (state === 'unchanged') continue;
  console.log(`  ${state.padEnd(9)} ${path.replace(home, '~')}${detail ? `  ${detail}` : ''}`);
}
const unchanged = results.filter((result) => result.status === 'unchanged').length;
if (unchanged) console.log(`  ${unchanged} unchanged`);
if (results.some((result) => result.status === 'refused')) process.exit(1);
