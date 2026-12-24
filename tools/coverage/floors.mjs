import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { uncoveredFile } from './v8.mjs';

export const TARGET = 95;
export const AREAS = ['tools/', 'shared/', 'project/loop/', 'project/templates/house-rules-wrapper.mjs'];
export const PYTHON = 'python';
export const FLOORED = [...AREAS, PYTHON];
export const FLOORS_FILE = 'tools/coverage/floors.json';
export const RAISE_COMMAND = 'node tools/coverage/check.mjs --raise';

export function reachableFloor(lines) {
  return Math.min(TARGET, Math.floor(lines));
}

export function inScope(path) {
  if (!path.endsWith('.mjs')) return false;
  if (/\.test\.mjs$/.test(path) || /(^|\/)fixtures\//.test(path)) return false;
  return (
    path.startsWith('tools/') ||
    path.startsWith('shared/') ||
    path.startsWith('project/loop/') ||
    path === 'project/templates/house-rules-wrapper.mjs'
  );
}

export function areaOf(path) {
  if (path === 'project/templates/house-rules-wrapper.mjs') return path;
  if (path.startsWith('project/loop/')) return 'project/loop/';
  if (path.startsWith('tools/')) return 'tools/';
  if (path.startsWith('shared/')) return 'shared/';
  return null;
}

function walkMjs(dir, prefix, files) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) walkMjs(join(dir, entry.name), rel, files);
    else if (entry.isFile()) files.push(rel);
  }
}

export function listInScope(root) {
  let files;
  try {
    files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
      .split('\n')
      .filter(Boolean);
  } catch {
    files = [];
    walkMjs(join(root, 'tools'), 'tools', files);
    walkMjs(join(root, 'shared'), 'shared', files);
    walkMjs(join(root, 'project/loop'), 'project/loop', files);
    if (existsSync(join(root, 'project/templates/house-rules-wrapper.mjs'))) {
      files.push('project/templates/house-rules-wrapper.mjs');
    }
  }
  return files.filter(inScope).sort();
}

export function percent(hitMaps) {
  let covered = 0;
  let total = 0;
  for (const hits of hitMaps) {
    total += hits.size;
    for (const hit of hits.values()) if (hit) covered += 1;
  }
  return { covered, total, value: total === 0 ? 100 : (covered / total) * 100 };
}

export function hasExecutableLines(source) {
  return source.split(/\r?\n/).some((line) => {
    const text = line.trim();
    return text && !text.startsWith('#!') && !text.startsWith('//') && !text.startsWith('/*') && !text.startsWith('*') && text !== '*/';
  });
}

export function fillReport(report, root, sources) {
  const filled = new Map(report);
  for (const path of sources) {
    if (filled.has(path)) continue;
    const file = join(root, path);
    if (!existsSync(file)) continue;
    filled.set(path, uncoveredFile(readFileSync(file, 'utf8')));
  }
  return filled;
}

export function areaStats(report, sources) {
  return AREAS.map((id) => {
    const files = sources.filter((path) => areaOf(path) === id);
    const present = files.filter((path) => report.has(path)).map((path) => report.get(path));
    return {
      id,
      files,
      lines: percent(present.map((file) => file.lines)),
      branches: percent(present.map((file) => file.branches)),
    };
  });
}

export function readFloors(root, file = FLOORS_FILE) {
  const path = join(root, file);
  if (!existsSync(path)) return null;
  return JSON.parse(readFileSync(path, 'utf8'));
}

export function writeFloors(root, floors, file = FLOORS_FILE) {
  const ordered = {};
  for (const id of AREAS) ordered[id] = floors[id];
  if (floors[PYTHON] !== undefined) ordered[PYTHON] = floors[PYTHON];
  writeFileSync(join(root, file), `${JSON.stringify(ordered, null, 2)}\n`);
}

function git(root, args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

export function mergeBase(root, base) {
  return git(root, ['merge-base', base, 'HEAD']);
}

export function baseFloors(root, commit, file = FLOORS_FILE) {
  try {
    return JSON.parse(git(root, ['show', `${commit}:${file}`]));
  } catch {
    return {};
  }
}

export function renamedTargets(root, commit) {
  const renamed = new Set();
  let text = '';
  try {
    text = git(root, ['diff', '--name-status', '-M50%', commit]);
  } catch {
    return renamed;
  }
  for (const line of text.split('\n')) {
    const match = /^R(\d+)\t([^\t]+)\t([^\t]+)$/.exec(line);
    if (match && Number(match[1]) >= 50) renamed.add(match[3]);
  }
  return renamed;
}

export function newSources(root, commit, sources) {
  let base = [];
  try {
    base = git(root, ['ls-tree', '-r', '--name-only', commit]).split('\n').filter(Boolean);
  } catch {
    base = [];
  }
  const known = new Set(base.filter(inScope));
  const renamed = renamedTargets(root, commit);
  return sources.filter((path) => !known.has(path) && !renamed.has(path));
}

export function floorProblems(floors, previous) {
  const problems = [];
  if (!floors) return ['missing floors file'];
  for (const id of FLOORED) {
    if (floors[id] === undefined) problems.push(`${id} has no floor`);
  }
  for (const [id, floor] of Object.entries(floors)) {
    if (!FLOORED.includes(id)) problems.push(`${id} has a floor but is not a coverage area`);
    if (!Number.isInteger(floor) || floor < 0 || floor > TARGET) {
      problems.push(`${id}: ${floor} is not a whole number from 0 to ${TARGET}`);
    }
    if (previous[id] !== undefined && floor < previous[id]) {
      problems.push(`${id}: lowered from ${previous[id]} to ${floor}, a floor only goes up`);
    }
  }
  return problems;
}

export function raisedFloors(floors, stats, names = FLOORED) {
  const next = { ...floors };
  for (const area of stats) {
    if (!names.includes(area.id)) continue;
    const current = Number.isInteger(floors[area.id]) ? floors[area.id] : 0;
    next[area.id] = Math.max(current, reachableFloor(area.lines.value));
  }
  return next;
}

export function pythonProblems(measured, floor) {
  if (!measured || measured.skipped) return [];
  if (!Number.isInteger(floor)) return [];
  if (measured.statements.value < floor) {
    return [`python statements ${measured.statements.value.toFixed(2)}% are below the floor ${floor}`];
  }
  return [];
}

export function judge({ report, floors, sources, added, root }) {
  const problems = [];
  const stats = areaStats(report, sources);
  for (const area of stats) {
    const floor = floors?.[area.id];
    if (floor === undefined) continue;
    if (area.lines.value < floor) {
      problems.push(`${area.id} lines ${area.lines.value.toFixed(2)}% are below the floor ${floor}`);
    }
  }
  for (const path of sources) {
    if (!report.has(path)) problems.push(`${path} is missing from the coverage report`);
  }
  for (const path of added) {
    const file = report.get(path);
    if (!file) continue;
    const source = existsSync(join(root, path)) ? readFileSync(join(root, path), 'utf8') : '';
    if (!hasExecutableLines(source)) continue;
    const lines = percent([file.lines]);
    if (lines.value < TARGET) {
      problems.push(`${path} is new and covers ${lines.value.toFixed(2)}% of its lines, under ${TARGET}`);
    }
  }
  const raises = stats
    .filter((area) => Number.isInteger(floors?.[area.id]) && reachableFloor(area.lines.value) > floors[area.id])
    .map((area) => ({ id: area.id, to: reachableFloor(area.lines.value) }));
  return { stats, problems, raises, ok: problems.length === 0 };
}
