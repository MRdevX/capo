#!/usr/bin/env node
// The merge half of the agent ticket loop. The orchestrator in the autopilot skill
// decides which ticket is worked on (ranked by agent-loop.mjs); this decides whether the PR
// that came out of it may land without a human.
//
//   status <pr>  -> the verdict for one PR, reads only
//   merge  <pr>  -> poll until the checks settle, then merge with the repository's allowed method
//                   (squash, else a merge commit, else rebase), or exit non-zero
//   main-health  -> was the last run of `mainWorkflow` (docs/agent/ticket-loop.json, else any
//                   workflow) on main green (the next pass's precondition)
//
// Why the checks are polled here instead of `gh pr merge --auto`: GitHub auto-merge needs
// `allow_auto_merge` plus at least one required status check, and branch protection is not
// available on every plan. With nothing required, GitHub reports a PR whose
// Verify run failed as perfectly mergeable, so the green/red call cannot be delegated to it
// and has to be made from the check runs themselves.
//
// Why a script rather than the agent's judgement, same reasoning as agent-loop.mjs: the
// merge is the one step of the loop that the loop cannot undo, so it is an exit code rather
// than a model reading a screenful of CI output and deciding it looks fine.
//
// Some projects run no workflow on a PR at all (some dispatch them on demand), so a PR
// with no Actions check is green rather than pending -- but only once the grace window
// has passed, because an empty check list is also what GitHub returns in the seconds between
// the push and a dispatched run being queued. Merging inside that window merges before it starts.
// A project whose PR gate must have passed lists it in `requiredChecks`
// (docs/agent/ticket-loop.json): until each named check has passed, the PR is pending, however
// long the runner takes to pick it up, so a gate that never ran never reads as green.
//
// No pnpm install, no dependencies beyond the `gh` CLI, so a cloud routine costs a checkout
// and nothing else. Pull requests go through REST `gh api`: cloud sessions block `gh pr` (GraphQL).
//
// Exit codes: 0 done, 1 error, 4 checks red, 5 timed out, 6 blocked, 7 main is red.

import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { checksFrom, verdict } from './lib/checks.mjs';
import { fail, out } from './lib/cli.mjs';
import { CONFIG_FILE, checkoutRoot, loopConfig } from './lib/config.mjs';
import { mergeMethod } from './lib/merge-method.mjs';
import { prRef, pullRequestFrom } from './lib/pull-request.mjs';

let REPO = 'repos/{owner}/{repo}';

const EXIT = { ok: 0, error: 1, red: 4, timeout: 5, blocked: 6, mainRed: 7 };

const DEFAULT_TIMEOUT_MINS = 25;
const DEFAULT_POLL_SECS = 20;
const DEFAULT_GRACE_SECS = 120;

function arg(name, fallback) {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? fallback : process.argv[index + 1];
}

function num(name, fallback) {
  const raw = arg(name);
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) fail(`--${name} must be a non-negative number.`);
  return value;
}

function stop(payload, code) {
  out(payload);
  process.exit(code);
}

/** A failed call is data here: the caller decides whether it stops the run. */
function gh(args) {
  try {
    return { status: 0, stdout: execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }) };
  } catch (error) {
    if (error.code === 'ENOENT') {
      fail('The `gh` CLI is not installed. https://cli.github.com');
    }
    return {
      status: error.status ?? 1,
      stdout: error.stdout ?? '',
      stderr: error.stderr ?? String(error.message ?? ''),
    };
  }
}

function ghJson(args, what) {
  const result = gh(args);
  if (!result.stdout.trim()) {
    fail(`gh returned nothing while reading ${what}: ${result.stderr?.trim() || 'no output'}`);
  }
  try {
    return JSON.parse(result.stdout);
  } catch {
    fail(`gh returned unparseable JSON while reading ${what}.`);
  }
}

const sleep = (seconds) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));

function pullPath(pr) {
  const ref = prRef(pr);
  if (!ref) fail(`Not a pull request number or URL: ${pr}`);
  return `${REPO}/pulls/${ref.number}`;
}

const listAll = (path, what) => ghJson(['api', '--paginate', '--slurp', path], what);

function readPr(pr) {
  const pull = ghJson(['api', pullPath(pr)], `pull request ${pr}`);
  const reviews = listAll(`${pullPath(pr)}/reviews?per_page=100`, `the reviews of ${pr}`).flat();
  return pullRequestFrom(pull, reviews);
}

/**
 * Everything that makes a PR unmergeable regardless of CI. `mergeStateStatus` is deliberately
 * not consulted for the green decision: with no required checks it reports UNSTABLE, which
 * GitHub is happy to merge, for exactly the failing Verify run this script exists to catch.
 */
function blockedReason(pr) {
  if (pr.state === 'MERGED') return 'already merged';
  if (pr.state === 'CLOSED') return 'closed without merging';
  if (pr.isDraft) return 'still a draft';
  if (pr.mergeable === 'CONFLICTING') return 'conflicts with main';
  if (pr.reviewDecision === 'CHANGES_REQUESTED') return 'a reviewer requested changes';
  return null;
}

// Path-filtered workflows never report, and neither does a run that has not been queued yet: both are an
// empty list. Check runs default to the latest run of each name, as `gh pr checks` shows them.
function readChecks(detail) {
  const sha = detail.headRefOid;
  const what = `the checks of ${detail.url}`;
  const runs = listAll(`${REPO}/commits/${sha}/check-runs?per_page=100`, what).flatMap((page) => page.check_runs);
  const workflows = listAll(`${REPO}/actions/runs?head_sha=${sha}&per_page=100`, what).flatMap((page) => page.workflow_runs);
  const statuses = listAll(`${REPO}/commits/${sha}/statuses?per_page=100`, what).flat();
  const latest = new Map();
  for (const status of statuses) if (!latest.has(status.context)) latest.set(status.context, status);
  return checksFrom(runs, workflows, [...latest.values()]);
}

/**
 * Only GitHub Actions check runs carry a workflow name. Third-party apps installed on the
 * repo report with an empty one, and at least one of those (`[code]smith`) attaches to every
 * PR within seconds of it opening. It is not a gate and must never be mistaken for one:
 * counting it as "a check has arrived" is what would let a PR look green before Verify has
 * been queued.
 */
const isActionsCheck = (check) => Boolean(check.workflow);

function requiredChecks() {
  if (!existsSync(join(checkoutRoot, CONFIG_FILE))) return [];
  return loopConfig().requiredChecks ?? [];
}


function describe(checks) {
  return checks.map((check) => ({
    name: check.name,
    workflow: check.workflow ?? null,
    bucket: check.bucket,
    link: check.link ?? null,
  }));
}

async function settle(pr, { deadline, pollSecs, graceSecs, onTick }) {
  const required = requiredChecks();
  const graceUntil = Date.now() + graceSecs * 1000;

  for (;;) {
    const detail = readPr(pr);
    const blocked = blockedReason(detail);
    if (blocked) return { outcome: 'blocked', reason: blocked, detail, checks: [] };

    const checks = readChecks(detail);
    const { state, failing, pending, waitingFor } = verdict(checks, required);

    if (state === 'red') return { outcome: 'red', detail, checks, failing };

    // Green with an Actions run on it is green now. Green with nothing but third-party checks
    // means either a PR no dispatched workflow gates, or a run that has not been queued yet,
    // and those two are indistinguishable until the grace window closes.
    const gated = checks.some(isActionsCheck);
    const settled = state === 'green' && (gated || Date.now() >= graceUntil);
    if (settled) return { outcome: 'green', detail, checks, gated };

    if (Date.now() >= deadline) {
      return { outcome: 'timeout', detail, checks, pending, waitingFor };
    }

    onTick?.({ state, checks, pending, waitingFor });
    await sleep(pollSecs);
  }
}

async function cmdStatus(pr) {
  if (!pr) fail('status needs a PR number or URL.');

  const detail = readPr(pr);
  const blocked = blockedReason(detail);
  const checks = readChecks(detail);
  const { state, waitingFor } = verdict(checks, requiredChecks());

  out({
    ok: true,
    action: 'status',
    pr: detail.url,
    title: detail.title,
    branch: detail.headRefName,
    prState: detail.state,
    blocked,
    checkState: blocked ? 'n/a' : state,
    gated: checks.some(isActionsCheck),
    waitingFor,
    behind: detail.mergeStateStatus === 'BEHIND',
    checks: describe(checks),
  });
}

async function cmdMerge(pr) {
  if (!pr) fail('merge needs a PR number or URL.');

  const timeoutMins = num('timeout-mins', DEFAULT_TIMEOUT_MINS);
  const pollSecs = num('poll-secs', DEFAULT_POLL_SECS);
  const graceSecs = num('grace-secs', DEFAULT_GRACE_SECS);

  const onTick = ({ state, pending, waitingFor }) => {
    const names = [...new Set([...pending.map((check) => check.name), ...waitingFor])].join(', ');
    console.error(`waiting: ${state}${names ? ` (${names})` : ' (no workflow run yet)'}`);
  };

  const deadline = Date.now() + timeoutMins * 60_000;
  let result = await settle(pr, { deadline, pollSecs, graceSecs, onTick });

  // One catch-up merge of main into the branch, no more. CI proved the branch green against
  // an older base, and a second pass would mean another loop is merging faster than this one
  // can land, which is a situation for a human rather than a retry.
  if (result.outcome === 'green' && result.detail.mergeStateStatus === 'BEHIND') {
    console.error('branch is behind main, updating it and re-checking');
    const updated = gh(['api', '-X', 'PUT', `${pullPath(pr)}/update-branch`]);
    if (updated.status !== 0) {
      stop(
        {
          ok: false,
          action: 'merge',
          pr,
          outcome: 'blocked',
          reason: `behind main and the branch update failed: ${updated.stderr?.trim()}`,
        },
        EXIT.blocked,
      );
    }
    await sleep(pollSecs);
    result = await settle(pr, { deadline, pollSecs, graceSecs, onTick });
  }

  const base = { action: 'merge', pr: result.detail?.url ?? pr, checks: describe(result.checks) };

  if (result.outcome === 'blocked') {
    stop({ ok: false, ...base, outcome: 'blocked', reason: result.reason }, EXIT.blocked);
  }
  if (result.outcome === 'red') {
    stop(
      {
        ok: false,
        ...base,
        outcome: 'red',
        failing: describe(result.failing),
        reason: 'CI is red on this PR.',
      },
      EXIT.red,
    );
  }
  if (result.outcome === 'timeout') {
    stop(
      {
        ok: false,
        ...base,
        outcome: 'timeout',
        pending: describe(result.pending),
        waitingFor: result.waitingFor,
        reason: `Checks did not settle within ${timeoutMins} minutes.`,
      },
      EXIT.timeout,
    );
  }

  const method = mergeMethod(ghJson(['api', REPO], 'the repository settings'));
  if (!method) fail('The repository allows no merge method.');
  const merged = gh(['api', '-X', 'PUT', `${pullPath(pr)}/merge`, '-f', `merge_method=${method}`, '-f', `sha=${result.detail.headRefOid}`]);
  if (merged.status !== 0) {
    fail(`Checks were green but the merge failed: ${merged.stderr?.trim() || 'unknown error'}`);
  }
  // The remote branch only; a repository that deletes head branches itself makes this a no-op that fails.
  // A fork's branch is not ours: a base-repo branch of the same name must survive.
  if (result.detail.headInBaseRepo) {
    const ref = result.detail.headRefName.split('/').map(encodeURIComponent).join('/');
    gh(['api', '-X', 'DELETE', `${REPO}/git/refs/heads/${ref}`]);
  }

  const after = readPr(pr);
  out({
    ok: true,
    ...base,
    outcome: 'merged',
    title: after.title,
    sha: after.headRefOid,
    // False means no workflow gates this diff, only the path filters. Worth seeing in the
    // run log, because it is also what a misconfigured path filter looks like.
    gated: Boolean(result.gated),
  });
}

/**
 * Read at the start of a pass rather than waited on at the end of one. The staging deploy
 * takes minutes, and blocking the loop on it would halve the throughput that auto-merge is
 * for. Catching a broken main one pass late is enough, because the cost being avoided is
 * branching a new ticket off it, not the breakage itself.
 */
async function cmdMainHealth() {
  const { mainWorkflow } = loopConfig();
  const runs = ghJson(
    [
      'run',
      'list',
      ...(mainWorkflow ? ['--workflow', mainWorkflow] : []),
      '--branch',
      'main',
      '--limit',
      '1',
      '--json',
      'status,conclusion,headSha,url,createdAt',
    ],
    'the last Main run',
  );

  const [run] = runs;
  if (!run) {
    return out({ ok: true, action: 'main-health', state: 'none', message: 'No Main run yet.' });
  }

  if (run.status !== 'completed') {
    return out({ ok: true, action: 'main-health', state: 'running', run: run.url });
  }

  // `cancelled` on main is a human stopping a deploy; it counts as red.
  const healthy = run.conclusion === 'success';
  const payload = {
    ok: healthy,
    action: 'main-health',
    state: healthy ? 'green' : 'red',
    conclusion: run.conclusion,
    sha: run.headSha,
    run: run.url,
  };

  if (!healthy) {
    payload.error = 'The last Main run failed. Stop the loop and fix main before shipping more.';
    stop(payload, EXIT.mainRed);
  }
  out(payload);
}

async function main() {
  const [command, positional] = process.argv.slice(2);
  const target = prRef(positional);
  if (target?.repo) REPO = `repos/${target.repo}`;

  if (!command || command === 'help') {
    console.log(
      [
        'Usage:',
        '  agent-merge.mjs status <pr>',
        '  agent-merge.mjs merge  <pr> [--timeout-mins 25] [--poll-secs 20] [--grace-secs 120]',
        '  agent-merge.mjs main-health',
      ].join('\n'),
    );
    process.exit(command ? EXIT.ok : EXIT.error);
  }

  switch (command) {
    case 'status':
      return cmdStatus(positional);
    case 'merge':
      return cmdMerge(positional);
    case 'main-health':
      return cmdMainHealth();
    default:
      fail(`Unknown command "${command}". Try: status, merge, main-health.`);
  }
}

main().catch((error) => fail(error.message));
