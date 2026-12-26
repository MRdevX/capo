#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { PYTHON, pythonProblems, readFloors } from './floors.mjs';

const repo = dirname(dirname(dirname(fileURLToPath(import.meta.url))));

export const PYTHON_SELFTESTS = [
  'shared/scripts/md2adf.py',
  'shared/scripts/draft-lint.py',
  'skills/impact/scripts/contract-check.py',
];

const HOOK = 'import coverage\ncoverage.process_startup()\n';

export function coverageAvailable() {
  return spawnSync('python3', ['-I', '-c', 'import coverage'], { encoding: 'utf8' }).status === 0;
}

function walkPy(dir, prefix, files) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) walkPy(join(dir, entry.name), rel, files);
    else if (entry.isFile() && entry.name.endsWith('.py')) files.push(rel);
  }
}

export function listPythonSources(root) {
  const listed = spawnSync('git', ['ls-files', '-co', '--exclude-standard', '--', '*.py'], {
    cwd: root,
    encoding: 'utf8',
  });
  let files;
  if (listed.status === 0) files = listed.stdout.split('\n').filter(Boolean);
  else {
    files = [];
    walkPy(root, '', files);
  }
  return files.filter((path) => path.endsWith('.py') && !/(^|\/)fixtures\//.test(path)).sort();
}

function python(args, options) {
  return spawnSync('python3', args, { encoding: 'utf8', ...options });
}

function writeRc(dir, dataFile, sources) {
  const rc = join(dir, 'coveragerc');
  writeFileSync(
    rc,
    ['[run]', 'branch = True', 'parallel = True', `data_file = ${dataFile}`, 'include =', ...sources.map((path) => `    ${path}`), ''].join(
      '\n',
    ),
  );
  return rc;
}

function share(covered, total) {
  return { covered, total, value: total === 0 ? 100 : (covered / total) * 100 };
}

function collectorVersion() {
  const result = python(['-I', '-c', 'import coverage; print(coverage.__version__)']);
  return result.status === 0 ? result.stdout.trim() : 'unknown';
}

function collectorDir() {
  const result = python(['-I', '-c', 'import coverage, os; print(os.path.dirname(os.path.dirname(coverage.__file__)))']);
  return result.status === 0 ? result.stdout.trim() : '';
}

function printCount(label, stats, floor) {
  const statements = `${stats.statements.value.toFixed(2)}% (${stats.statements.covered}/${stats.statements.total})`;
  const branches = stats.branches.total ? `${stats.branches.value.toFixed(2)}% (${stats.branches.covered}/${stats.branches.total})` : 'n/a';
  const held = floor === undefined ? 'no floor' : `floor ${floor}`;
  console.log(`${label} statements ${statements} branches ${branches} ${held}`);
}

function readReport(path, root, sources) {
  const report = JSON.parse(readFileSync(path, 'utf8'));
  const files = new Map();
  for (const [name, file] of Object.entries(report.files ?? {})) {
    const rel = name.startsWith('/') ? relative(root, name) : name;
    files.set(rel, file.summary);
  }
  const problems = sources.filter((source) => !files.has(source)).map((source) => `${source} is missing from the Python coverage report`);
  const totals = report.totals ?? {};
  return {
    problems,
    files,
    statements: share(totals.covered_lines ?? 0, totals.num_statements ?? 0),
    branches: share(totals.covered_branches ?? 0, totals.num_branches ?? 0),
  };
}

export function measurePython({
  root = repo,
  scripts = PYTHON_SELFTESTS,
  sources = listPythonSources(root),
  floor,
  judge = false,
} = {}) {
  if (!sources.length) return { ok: true, skipped: true, problems: [] };
  if (!coverageAvailable()) {
    console.error('python: coverage.py is missing; install python3-coverage');
    return { ok: false, skipped: false, problems: ['python: coverage.py is missing; install python3-coverage'] };
  }

  const present = scripts.filter((script) => existsSync(join(root, script)));
  if (!present.length) {
    console.error('python: no self-test entry ran');
    return { ok: false, skipped: false, problems: ['python: no self-test entry ran'] };
  }

  const dir = mkdtempSync(join(tmpdir(), 'capo-python-coverage-'));
  const hook = join(dir, 'hook');
  mkdirSync(hook);
  writeFileSync(join(hook, 'sitecustomize.py'), HOOK);
  const rc = writeRc(
    dir,
    join(dir, '.coverage'),
    sources.map((path) => join(root, path)),
  );
  const env = {
    ...process.env,
    COVERAGE_PROCESS_START: rc,
    PYTHONPATH: [hook, collectorDir(), process.env.PYTHONPATH].filter(Boolean).join(':'),
  };

  try {
    for (const script of present) {
      const result = python(['-I', '-m', 'coverage', 'run', `--rcfile=${rc}`, join(root, script), '--selftest'], {
        cwd: root,
        env,
      });
      if (result.status !== 0) {
        if (result.stdout) process.stdout.write(result.stdout);
        if (result.stderr) process.stderr.write(result.stderr);
        console.error(`python: ${script} --selftest failed`);
        return { ok: false, skipped: false, problems: [`python: ${script} --selftest failed`] };
      }
    }

    const combined = python(['-m', 'coverage', 'combine', `--rcfile=${rc}`], { cwd: root, env });
    if (combined.status !== 0) {
      if (combined.stderr) process.stderr.write(combined.stderr);
      console.error('python: coverage combine failed');
      return { ok: false, skipped: false, problems: ['python: coverage combine failed'] };
    }

    const jsonPath = join(dir, 'coverage.json');
    const json = python(['-m', 'coverage', 'json', `--rcfile=${rc}`, '-o', jsonPath], { cwd: root, env });
    if (json.status !== 0 || !existsSync(jsonPath)) {
      if (json.stderr) process.stderr.write(json.stderr);
      console.error('python: the self-tests ran and produced no coverage result');
      return { ok: false, skipped: false, problems: ['python: the self-tests ran and produced no coverage result'] };
    }

    const measured = readReport(jsonPath, root, sources);
    const held = Number.isInteger(floor) ? floor : undefined;
    const problems = [...measured.problems, ...(judge ? pythonProblems({ ...measured, skipped: false }, held) : [])];
    console.log(`python collector: ${collectorVersion()}`);
    console.log('python: measured');
    for (const source of sources) {
      const summary = measured.files.get(source);
      if (!summary) continue;
      printCount(
        source,
        {
          statements: share(summary.covered_lines, summary.num_statements),
          branches: share(summary.covered_branches, summary.num_branches),
        },
      );
    }
    printCount('python', measured, held);
    if (problems.length) {
      for (const problem of problems) console.error(problem);
      return { ...measured, ok: false, skipped: false, problems };
    }
    return { ...measured, ok: true, skipped: false, problems: [] };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({
    options: {
      root: { type: 'string' },
    },
  });
  const root = resolve(values.root ?? repo);
  const floors = readFloors(root);
  const result = measurePython({ root, floor: floors?.[PYTHON], judge: Number.isInteger(floors?.[PYTHON]) });
  process.exit(result.ok ? 0 : 1);
}
