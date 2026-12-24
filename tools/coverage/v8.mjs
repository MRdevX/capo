import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const LOOP_COPY = `${sep}.agents${sep}loop${sep}`;
const COVERAGE_FILE = /^coverage-\d+-\d+-\d+\.json$/;

export function remapPath(absPath, root) {
  const at = absPath.lastIndexOf(LOOP_COPY);
  if (at === -1) return absPath;
  const mapped = join(root, 'project/loop', absPath.slice(at + LOOP_COPY.length));
  return existsSync(mapped) ? mapped : absPath;
}

export function remapUrl(url, root) {
  if (!url?.startsWith('file:')) return null;
  try {
    return remapPath(fileURLToPath(url), root);
  } catch {
    return null;
  }
}

export function sourceLines(source) {
  const parts = source.split(/(?<=\r?\n)/u);
  const lines = [];
  let offset = 0;
  for (let i = 0; i < parts.length; i += 1) {
    const src = parts[i];
    const newline = /(\r?\n)$/u.exec(src)?.[0].length ?? 0;
    const startOffset = offset;
    const endOffset = startOffset + src.length - newline;
    lines.push({
      line: i + 1,
      startOffset,
      endOffset,
      count: startOffset === endOffset ? 1 : 0,
    });
    offset += src.length;
  }
  return lines;
}

function mapRangeToLines(range, lines) {
  const { startOffset, endOffset, count } = range;
  let start = 0;
  let end = lines.length;
  while (start <= end) {
    const mid = Math.floor((start + end) / 2);
    let index = mid;
    let line = lines[index];
    if (startOffset >= line?.startOffset && startOffset <= line?.endOffset) {
      while (endOffset > line?.startOffset) {
        if (startOffset <= line.startOffset && endOffset >= line.endOffset) line.count = count;
        index += 1;
        line = lines[index];
      }
      break;
    }
    if (startOffset >= line?.endOffset) start = mid + 1;
    else end = mid - 1;
  }
}

export function hitsFromScript(script, source) {
  const lines = sourceLines(source);
  const branches = new Map();
  for (const fn of script.functions ?? []) {
    for (const range of fn.ranges ?? []) {
      mapRangeToLines(range, lines);
      if (fn.isBlockCoverage) {
        const key = `${range.startOffset}:${range.endOffset}`;
        branches.set(key, branches.get(key) === true || range.count > 0);
      }
    }
  }
  return {
    lines: new Map(lines.map((line) => [line.line, line.count > 0])),
    branches,
  };
}

function mergeHits(into, from) {
  for (const [key, hit] of from) into.set(key, hit || into.get(key) === true);
}

export function uncoveredFile(source) {
  const lines = sourceLines(source);
  return {
    lines: new Map(lines.map((line) => [line.line, line.count > 0])),
    branches: new Map(),
  };
}

export function coverageFiles(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((name) => COVERAGE_FILE.test(name));
}

export function readCoverage(dir, root) {
  const names = coverageFiles(dir);
  if (!names.length) return null;
  const merged = new Map();
  let parsed = 0;
  for (const name of names) {
    let data;
    try {
      data = JSON.parse(readFileSync(join(dir, name), 'utf8'));
    } catch {
      continue;
    }
    parsed += 1;
    for (const script of data.result ?? []) {
      const path = remapUrl(script.url, root);
      if (!path || !existsSync(path)) continue;
      const rel = relative(root, path).split(sep).join('/');
      if (rel.startsWith('../')) continue;
      const hits = hitsFromScript(script, readFileSync(path, 'utf8'));
      if (!merged.has(rel)) merged.set(rel, { lines: new Map(), branches: new Map() });
      mergeHits(merged.get(rel).lines, hits.lines);
      mergeHits(merged.get(rel).branches, hits.branches);
    }
  }
  return parsed ? merged : null;
}
