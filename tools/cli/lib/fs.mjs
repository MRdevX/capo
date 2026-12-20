import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, readlinkSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

export function isSymlink(path) {
  try {
    return lstatSync(path).isSymbolicLink();
  } catch {
    return false;
  }
}

export function filesUnder(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? filesUnder(path) : [path];
  });
}

export function sha256(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

export function readJson(path, fallback) {
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : fallback;
}

export function writeJson(path, value) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

export function link(target, path, { dryRun, report }, { relativeTarget = false } = {}) {
  const linked = isSymlink(path);
  if (linked && resolve(dirname(path), readlinkSync(path)) === target) return report('unchanged', path);
  if (!linked && existsSync(path)) return report('refused', path, 'exists and is not a symlink; move it away and rerun');
  if (!dryRun) {
    if (linked) unlinkSync(path);
    mkdirSync(dirname(path), { recursive: true });
    symlinkSync(relativeTarget ? relative(dirname(path), target) : target, path);
  }
  return report(linked ? 'relinked' : 'linked', path, target);
}
