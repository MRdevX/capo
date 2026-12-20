import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const loop = dirname(dirname(fileURLToPath(import.meta.url)));

export function loopRepo(config, { remote = 'git@github.com:example/app.git' } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'loop-'));
  const repo = join(root, 'repo');
  spawnSync('git', ['init', '--quiet', '-b', 'main', repo]);
  spawnSync('git', ['remote', 'add', 'origin', remote], { cwd: repo });
  cpSync(loop, join(repo, '.agents', 'loop'), { recursive: true });
  mkdirSync(join(repo, 'docs', 'agent'), { recursive: true });
  writeFileSync(join(repo, 'docs', 'agent', 'ticket-loop.json'), JSON.stringify(config));

  const bin = join(root, 'bin');
  mkdirSync(bin);
  writeFileSync(join(bin, 'gh'), `#!/bin/sh\nexec node "${join(repo, '.agents/loop/fixtures/fake-gh.mjs')}" "$@"\n`);
  chmodSync(join(bin, 'gh'), 0o755);
  const routesFile = join(root, 'gh-routes.json');
  const ghLog = join(root, 'gh.log');
  const linearResponses = join(root, 'linear-responses.json');
  const linearLog = join(root, 'linear.log');
  for (const file of [ghLog, linearLog]) writeFileSync(file, '');
  writeFileSync(routesFile, '{}');
  writeFileSync(linearResponses, '[]');

  const readLog = (file) =>
    readFileSync(file, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line));

  return {
    root,
    repo,
    routes: (routes) => writeFileSync(routesFile, JSON.stringify(routes)),
    linear: (responses) => writeFileSync(linearResponses, JSON.stringify(responses)),
    ghCalls: () => readLog(ghLog),
    linearCalls: () => readLog(linearLog),
    run(script, args, { env = {}, nodeArgs = [] } = {}) {
      const { LINEAR_API_KEY: _key, ...inherited } = process.env;
      const result = spawnSync(process.execPath, [...nodeArgs, join('.agents/loop', script), ...args], {
        cwd: repo,
        encoding: 'utf8',
        env: {
          ...inherited,
          PATH: `${bin}:${process.env.PATH}`,
          FAKE_GH_ROUTES: routesFile,
          FAKE_GH_LOG: ghLog,
          FAKE_LINEAR_RESPONSES: linearResponses,
          FAKE_LINEAR_LOG: linearLog,
          ...env,
        },
      });
      let json = null;
      try {
        json = JSON.parse(result.stdout);
      } catch {}
      return { status: result.status, json, stdout: result.stdout, stderr: result.stderr };
    },
    linearRun(args, env = { LINEAR_API_KEY: 'test-key' }) {
      return this.run('linear.mjs', args, { env, nodeArgs: ['--import', join(repo, '.agents/loop/fixtures/fake-linear-fetch.mjs')] });
    },
    cleanup: () => rmSync(root, { recursive: true, force: true }),
  };
}
