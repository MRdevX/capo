import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { projectPaths, source } from '../install-map.mjs';
import { link, readJson, sha256, writeJson } from '../lib/fs.mjs';
import { ownedName, projectSkills, subagents, vendoredCopies } from '../lib/inventory.mjs';
import { mergeHouseHooks } from '../settings-hooks.mjs';
import { mergeHouseDenyRules } from '../settings-permissions.mjs';

function sourceCommit() {
  const git = (...args) => execFileSync('git', args, { cwd: source, encoding: 'utf8' }).trim();
  const commit = git('rev-parse', 'HEAD');
  return git('status', '--porcelain') ? `${commit}-dirty` : commit;
}

export function readSettings(project) {
  const path = join(project, projectPaths.settings);
  return { path, settings: readJson(path, {}) };
}

function removeStale(dir, current, { dryRun, report }) {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    if (!ownedName(name) || current.includes(name)) continue;
    if (!dryRun) rmSync(join(dir, name), { recursive: true });
    report('removed', join(dir, name));
  }
}

function removeDropped(project, previousFiles, wanted, { dryRun, report }) {
  for (const file of Object.keys(previousFiles).filter((file) => !wanted.has(file))) {
    const path = join(project, file);
    if (!existsSync(path)) continue;
    if (!dryRun) {
      rmSync(path);
      for (let dir = dirname(path); dir !== project && !readdirSync(dir).length; dir = dirname(dir)) rmSync(dir, { recursive: true });
    }
    report('removed', path, 'no longer part of house-rules');
  }
}

function copyFiles(project, copies, { dryRun, report }) {
  const files = {};
  for (const [from, to] of copies) {
    const hash = sha256(from);
    const existed = existsSync(to);
    files[relative(project, to)] = hash;
    if (existed && sha256(to) === hash) {
      report('unchanged', to);
      continue;
    }
    if (!dryRun) {
      mkdirSync(dirname(to), { recursive: true });
      cpSync(from, to);
    }
    report(existed ? 'updated' : 'added', to);
  }
  return files;
}

function syncSettings({ path, settings }, writtenDenyRules, { dryRun, report }) {
  const { settings: merged, written } = mergeHouseDenyRules(mergeHouseHooks(settings), writtenDenyRules);
  if (JSON.stringify(merged) === JSON.stringify(settings)) {
    report('unchanged', path);
    return written;
  }
  const existed = existsSync(path);
  if (!dryRun) writeJson(path, merged);
  report(existed ? 'updated' : 'added', path, 'house hooks and deny rules');
  return written;
}

export function sync({ project, ...context }) {
  const lockPath = join(project, projectPaths.lock);
  const previous = readJson(lockPath, null);
  const settings = readSettings(project);
  const commit = sourceCommit();

  removeStale(join(project, projectPaths.skills), projectSkills, context);
  removeStale(join(project, projectPaths.agents), subagents, context);

  const copies = vendoredCopies(project);
  removeDropped(project, previous?.files ?? {}, new Set(copies.map(([, to]) => relative(project, to))), context);
  const files = copyFiles(project, copies, context);

  // Subagents live in .claude/agents and cite ../shared, so .claude needs the folder beside them.
  link(join(project, projectPaths.shared), join(project, projectPaths.sharedLink), context, { relativeTarget: true });
  const denyRules = syncSettings(settings, previous?.denyRules, context);

  const lock = { source: 'github.com/MRdevX/capo', commit, files, denyRules };
  const same =
    previous?.commit === lock.commit &&
    JSON.stringify(previous?.files) === JSON.stringify(files) &&
    JSON.stringify(previous?.denyRules) === JSON.stringify(denyRules);
  if (same) return context.report('unchanged', lockPath);
  if (!context.dryRun) writeJson(lockPath, lock);
  return context.report(previous ? 'updated' : 'added', lockPath, lock.commit);
}
