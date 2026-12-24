#!/usr/bin/env node
import { homedir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { install } from './commands/install.mjs';
import { status } from './commands/status.mjs';
import { sync } from './commands/sync.mjs';
import { source } from './install-map.mjs';
import { JsonFileError } from './lib/fs.mjs';

const USAGE = 'Usage: house-rules <install|sync|status> [--dry-run] [--global] [--plugin|--vendor] [--project=<dir>] [--root=<dir>]';

function parse(argv) {
  try {
    return parseArgs({
      args: argv,
      allowPositionals: true,
      options: { 'dry-run': { type: 'boolean' }, global: { type: 'boolean' }, plugin: { type: 'boolean' }, vendor: { type: 'boolean' }, project: { type: 'string' }, root: { type: 'string' } },
    });
  } catch (error) {
    console.error(`house-rules: ${error.message}\n${USAGE}`);
    return process.exit(1);
  }
}

const { positionals, values } = parse(process.argv.slice(2));
const [command] = positionals;
const dryRun = Boolean(values['dry-run']);
const results = [];
const report = (status, path, detail = '') => results.push({ status, path, detail });
const context = { dryRun, report };

const commands = {
  install: () => install({ ...context, globalInstall: Boolean(values.global) }),
  sync: () => sync({ ...context, plugin: Boolean(values.plugin), vendor: Boolean(values.vendor), project: resolve(values.project ?? process.cwd()) }),
  status: () => status({ ...context, root: resolve(values.root ?? process.env.HOUSE_RULES_ROOT ?? dirname(dirname(source))) }),
};
if (!commands[command] || positionals.length > 1 || (values.plugin && values.vendor)) {
  console.error(USAGE);
  process.exit(1);
}
try {
  commands[command]();
} catch (error) {
  if (!(error instanceof JsonFileError)) throw error;
  console.error(`house-rules ${command}: ${error.message}`);
  process.exit(1);
}

const home = homedir();
console.log(`${dryRun ? '[dry run] ' : ''}house-rules ${command} from ${source}`);
for (const { status: state, path, detail } of results) {
  if (state === 'unchanged') continue;
  console.log(`  ${state.padEnd(9)} ${path.replace(home, '~')}${detail ? `  ${detail}` : ''}`);
}
const unchanged = results.filter((result) => result.status === 'unchanged').length;
if (unchanged) console.log(`  ${unchanged} unchanged`);
if (results.some((result) => result.status === 'refused')) process.exit(1);
