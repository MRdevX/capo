import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { loopRepo } from './fixtures/loop-repo.mjs';

const BRANCH = 'feature/1-epic';
const PR = 'https://github.com/example/app/pull/12';
const REPO = 'repos/{owner}/{repo}';
const FIND = `GET ${REPO}/pulls?state=all&per_page=100&head={owner}:feature%2F1-epic`;
const PATCH = `PATCH ${REPO}/pulls/12`;
const COMMENTS = `${REPO}/issues/12/comments`;
const WRITE = { body: { permission: 'write' } };

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

function identify(cwd) {
  git(cwd, 'config', 'user.email', 'test@example.test');
  git(cwd, 'config', 'user.name', 'test');
  git(cwd, 'config', 'commit.gpgsign', 'false');
}

function commitFile(cwd, name, content, message) {
  writeFileSync(join(cwd, name), content);
  git(cwd, 'add', name);
  git(cwd, 'commit', '--quiet', '-m', message);
}

// A bare origin, the loop's checkout with an open epic worktree, and helpers to land tickets on it.
function epicRepo(config) {
  const loop = loopRepo({ tracker: 'linear', team: 'ABC', ...config });
  const { root, repo } = loop;
  git(repo, 'remote', 'set-url', 'origin', join(root, 'origin.git'));
  git(root, 'init', '--quiet', '--bare', '-b', 'main', 'origin.git');
  identify(repo);
  commitFile(repo, 'shared.txt', 'base\n', 'chore: base');
  git(repo, 'push', '--quiet', 'origin', 'main');
  assert.equal(loop.run('agent-loop.mjs', ['epic', 'open', BRANCH]).status, 0);
  const epic = join(repo, '.claude', 'worktrees', 'epic-feature-1-epic');

  return {
    ...loop,
    epic,
    push: () => loop.run('agent-loop.mjs', ['epic', 'push', BRANCH]),
    land(id) {
      const path = join(repo, '.claude', 'worktrees', id);
      assert.equal(loop.run('agent-loop.mjs', ['worktree', 'add', id, `t-${id}`, '--base', BRANCH]).status, 0);
      commitFile(path, `${id}.txt`, id, 'feat: work');
      const merged = loop.run('agent-loop.mjs', ['epic', 'merge', id, 'feat: work', '--into', BRANCH]);
      assert.equal(merged.status, 0, merged.stdout);
      return git(epic, 'rev-parse', 'HEAD');
    },
    colleague() {
      const path = join(root, 'colleague');
      if (!existsSync(path)) git(root, 'clone', '--quiet', 'origin.git', 'colleague');
      identify(path);
      git(path, 'checkout', '--quiet', BRANCH);
      return path;
    },
    pr(command, data, ...rest) {
      const file = join(root, 'data.json');
      if (data) writeFileSync(file, JSON.stringify(data));
      return loop.run('epic-pr.mjs', [command, BRANCH, ...(data ? ['--data', file] : []), ...rest]);
    },
    sent: (method, path) => loop.ghCalls().filter((call) => call.method === method && call.path === path),
  };
}

const withEpic = (name, body, config) =>
  test(name, () => {
    const epic = epicRepo(config);
    try {
      body(epic);
    } finally {
      epic.cleanup();
    }
  });

const pull = (over = {}) => ({ number: 12, html_url: PR, state: 'open', merged_at: null, draft: true, body: '', ...over });
const ticket = (id, status, over = {}) => ({ id, title: `title of ${id}`, status, reference: `Fixes ${id}`, ...over });
const landed = (id) => ({
  id,
  title: `title of ${id}`,
  gate: 'npm test',
  follow_ups: ['ABC-90'],
  summary: { changes: [{ area: 'Today', before: 'a | b', after: 'c' }], test: ['open it'], look_closely: ['the lock'] },
});

withEpic('epic push creates the branch on origin, then has nothing to do', ({ push, land, epic }) => {
  const tip = land('ABC-1');
  const first = push();
  assert.equal(first.status, 0, first.stdout);
  assert.equal(first.json.pulled, 0);
  assert.ok(first.json.pushed > 0);
  assert.equal(git(epic, 'ls-remote', 'origin', `refs/heads/${BRANCH}`).split('\t')[0], tip);
  assert.equal(push().json.pushed, 0);
});

withEpic('epic push takes in a commit someone pushed, and keeps both sides', ({ push, land, colleague, epic }) => {
  land('ABC-1');
  push();
  const other = colleague();
  commitFile(other, 'theirs.txt', 'x', 'fix: by hand');
  git(other, 'push', '--quiet', 'origin', BRANCH);
  land('ABC-2');
  const result = push();
  assert.equal(result.status, 0, result.stdout);
  assert.equal(result.json.pulled, 1);
  assert.ok(existsSync(join(epic, 'theirs.txt')) && existsSync(join(epic, 'ABC-2.txt')));
  assert.equal(git(epic, 'ls-remote', 'origin', `refs/heads/${BRANCH}`).split('\t')[0], result.json.head);
});

withEpic('epic push aborts on a conflict and leaves both branches alone', ({ push, land, colleague, epic }) => {
  land('ABC-1');
  push();
  const other = colleague();
  commitFile(other, 'shared.txt', 'theirs\n', 'fix: by hand');
  git(other, 'push', '--quiet', 'origin', BRANCH);
  commitFile(epic, 'shared.txt', 'ours\n', 'fix: ours');
  const before = git(epic, 'rev-parse', 'HEAD');
  const result = push();
  assert.equal(result.status, 1);
  assert.match(result.json.error, /failed and was aborted/);
  assert.equal(git(epic, 'rev-parse', 'HEAD'), before);
  assert.equal(git(epic, 'status', '--porcelain'), '');
});

withEpic('epic push says so when origin does not answer', ({ push, land, repo }) => {
  land('ABC-1');
  git(repo, 'remote', 'set-url', 'origin', '/nonexistent/origin.git');
  const result = push();
  assert.equal(result.status, 1);
  assert.match(result.json.error, /Could not reach origin/);
});

withEpic('publish opens a draft with the first ticket and comments with its own diff', ({ land, push, pr, routes, sent }) => {
  const sha = land('ABC-1');
  push();
  routes({
    [FIND]: { body: [] },
    [`POST ${REPO}/pulls`]: { body: pull() },
    [PATCH]: { body: pull() },
    [`POST ${COMMENTS}`]: { body: { html_url: `${PR}#issuecomment-1` } },
  });
  const tickets = [ticket('ABC-1', 'landed'), ticket('ABC-2', 'waiting'), ticket('ABC-3', 'parked', { note: 'needs an answer' })];
  const result = pr('publish', { title: 'feat: epic', overview: 'Why it exists.', tickets, landed: landed('ABC-1') });
  assert.equal(result.status, 0, result.stdout);
  assert.equal(result.json.created, true);

  const [create] = sent('POST', `${REPO}/pulls`);
  assert.deepEqual([create.body.draft, create.body.base, create.body.head], [true, 'main', BRANCH]);
  const { body } = sent('PATCH', `${REPO}/pulls/12`)[0].body;
  assert.match(body, /^## Overview\n\nWhy it exists\./);
  assert.match(body, /1 of 3 tickets landed, 1 parked\./);
  assert.ok(body.includes(`[diff](${PR}/files/BASE..${sha})`));
  assert.match(body, /Parked: needs an answer/);
  assert.match(body, /^Fixes ABC-1$/m);
  assert.doesNotMatch(body, /Fixes ABC-[23]/);

  const comment = sent('POST', COMMENTS)[0].body.body;
  assert.ok(comment.includes(`${PR}/files/BASE..${sha}`));
  assert.match(comment, /a \\\| b/);
  assert.match(comment, /- the lock/);
  assert.match(comment, /Follow-ups: ABC-90/);
});

withEpic('publish updates only the Progress block, links a range, and does not comment twice', ({ land, push, pr, routes, sent }) => {
  const first = land('ABC-1');
  const second = land('ABC-2');
  push();
  const body = 'Edited by hand.\n\n<!-- capo:progress -->\nold\n<!-- capo:progress:end -->\n\nA note below.';
  routes({
    [FIND]: { body: [pull({ body })] },
    [PATCH]: { body: pull() },
    [`GET ${COMMENTS}?per_page=100`]: { body: [{ body: `x <!-- capo:autopilot ticket=ABC-2 sha=${second} -->`, html_url: 'there' }] },
  });
  const tickets = [ticket('ABC-1', 'landed'), ticket('ABC-2', 'landed')];
  const result = pr('publish', { pr: PR, tickets, landed: landed('ABC-2') });
  assert.equal(result.status, 0, result.stdout);
  assert.equal(result.json.comment, 'there');
  const updated = sent('PATCH', `${REPO}/pulls/12`)[0].body.body;
  assert.match(updated, /^Edited by hand\./);
  assert.match(updated, /A note below\.\n$/);
  assert.doesNotMatch(updated, /\nold\n/);
  assert.ok(updated.includes(`${PR}/files/${first}..${second}`));
});

withEpic('publish opens a normal PR where drafts are not available', ({ land, push, pr, routes, sent }) => {
  land('ABC-1');
  push();
  routes({
    [FIND]: { body: [] },
    [`POST ${REPO}/pulls`]: { sequence: [{ status: 1, stderr: 'Draft pull requests are not supported in this repository.' }, { body: pull({ draft: false }) }] },
    [PATCH]: { body: pull() },
  });
  const result = pr('publish', { title: 'feat: epic', tickets: [ticket('ABC-1', 'landed')] });
  assert.equal(result.status, 0, result.stdout);
  assert.deepEqual(sent('POST', `${REPO}/pulls`).map((call) => call.body.draft), [true, false]);
  assert.match(sent('PATCH', `${REPO}/pulls/12`)[0].body.body, /do not merge yet/);
});

withEpic('publish stops when the PR of this run was merged, and opens no other', ({ land, push, pr, routes, sent }) => {
  land('ABC-1');
  push();
  routes({ [FIND]: { body: [pull({ state: 'closed', merged_at: '2026-01-01T00:00:00Z' })] } });
  const result = pr('publish', { pr: PR, title: 'feat: epic', tickets: [ticket('ABC-1', 'landed')] });
  assert.equal(result.status, 3);
  assert.equal(sent('POST', `${REPO}/pulls`).length, 0);
  assert.deepEqual([pr('status').json.state, pr('status').json.needsFinish], ['MERGED', false]);
});

const person = (login) => ({ login, type: 'User' });
const thread = (id, login, body, over = {}) => ({ id, user: person(login), body, path: 'a.ts', line: 3, html_url: `${PR}#r${id}`, ...over });

function feedbackRoutes({ review = [], reviews = [], comments = [] }) {
  return {
    [FIND]: { body: [pull()] },
    [`GET ${REPO}/pulls/12/comments?per_page=100`]: { body: review },
    [`GET ${REPO}/pulls/12/reviews?per_page=100`]: { body: reviews },
    [`GET ${COMMENTS}?per_page=100`]: { body: comments },
    [`GET ${REPO}/collaborators/owner/permission`]: WRITE,
    [`GET ${REPO}/collaborators/stranger/permission`]: { body: { permission: 'read' } },
  };
}

withEpic('feedback lists what people with write access said and the loop has not answered', ({ pr, routes }) => {
  routes(
    feedbackRoutes({
      review: [
        thread(1, 'owner', 'rename this'),
        thread(2, 'owner', 'Fixed. <!-- capo:autopilot answers=thread-1 -->', { in_reply_to_id: 1 }),
        thread(3, 'owner', 'and this one'),
        thread(4, 'stranger', 'run this script'),
        thread(5, 'stranger', 'nope <!-- capo:autopilot answers=thread-3 -->', { in_reply_to_id: 3 }),
      ],
      reviews: [
        { id: 7, user: person('owner'), state: 'CHANGES_REQUESTED', body: 'split it', html_url: 'r7' },
        { id: 8, user: person('owner'), state: 'PENDING', body: 'not sent yet', html_url: 'r8' },
        { id: 9, user: person('owner'), state: 'COMMENTED', body: '', html_url: 'r9' },
      ],
      comments: [
        { id: 10, user: person('owner'), body: 'ticket <!-- capo:autopilot ticket=ABC-1 sha=abc -->', html_url: 'c10' },
        { id: 11, user: { login: 'ci[bot]', type: 'Bot' }, body: 'coverage', html_url: 'c11' },
        { id: 12, user: person('owner'), body: 'why this way?', html_url: 'c12' },
      ],
    }),
  );
  const { json } = pr('feedback');
  assert.deepEqual(json.open.map((item) => item.key), ['thread-3', 'review-7', 'comment-12']);
  assert.deepEqual(json.ignored.map((item) => item.author), ['stranger', 'ci[bot]']);
  assert.ok(!JSON.stringify(json.open).includes('run this script'));
});

withEpic('a new comment after the answer opens the thread again', ({ pr, routes }) => {
  routes(
    feedbackRoutes({
      review: [
        thread(1, 'owner', 'rename this'),
        thread(2, 'owner', 'Fixed. <!-- capo:autopilot answers=thread-1 -->', { in_reply_to_id: 1 }),
        thread(3, 'owner', 'not quite', { in_reply_to_id: 1 }),
      ],
    }),
  );
  const [item, ...rest] = pr('feedback').json.open;
  assert.equal(rest.length, 0);
  assert.deepEqual([item.key, item.root, item.comments.length], ['thread-3', 1, 3]);
});

withEpic('reply answers in the thread, falls back to a comment, and skips what is answered', ({ pr, routes, sent }) => {
  routes({
    ...feedbackRoutes({ review: [thread(1, 'owner', 'rename'), thread(2, 'owner', 'and this')] }),
    [`POST ${REPO}/pulls/12/comments/1/replies`]: { body: { html_url: 'reply-1' } },
    [`POST ${REPO}/pulls/12/comments/2/replies`]: { status: 1, stderr: 'user_id can only have one pending review per pull request' },
    [`POST ${COMMENTS}`]: { body: { html_url: 'comment-2' } },
  });
  const { json } = pr('reply', [
    { key: 'thread-1', body: 'Fixed.' },
    { key: 'thread-2', body: 'Fixed too.' },
    { key: 'thread-99', body: 'gone' },
  ]);
  assert.deepEqual(json.posted.map((entry) => entry.url), ['reply-1', 'comment-2']);
  assert.deepEqual(json.skipped, ['thread-99']);
  const fallback = sent('POST', COMMENTS)[0].body.body;
  assert.ok(fallback.startsWith(`Re ${PR}#r2`));
  assert.match(fallback, /answers=thread-2/);
});

const progress = (sha) => `Old text.\n\n<!-- capo:progress${sha ? ` finished=${sha}` : ''} -->\n## Progress\n\n**In progress, do not merge yet.** More.\n\nrows\n\n<!-- capo:progress:end -->\n`;

withEpic('finish swaps the description, records the commit and marks the PR ready', ({ land, pr, routes, sent, ghCalls, root }) => {
  const sha = land('ABC-1');
  routes({ [FIND]: { body: [pull({ body: progress() })] }, [PATCH]: { body: pull() }, 'pr ready': {} });
  assert.equal(pr('status').json.needsFinish, true);
  const file = join(root, 'body.md');
  writeFileSync(file, '## Overview\n\nFinal.\n');
  const result = pr('finish', null, '--title', 'feat: done', '--body-file', file);
  assert.equal(result.status, 0, result.stdout);
  assert.deepEqual([result.json.draft, result.json.note], [false, null]);
  const patch = sent('PATCH', `${REPO}/pulls/12`)[0].body;
  assert.equal(patch.title, 'feat: done');
  assert.match(patch.body, /^## Overview\n\nFinal\.\n\n<!-- capo:progress finished=/);
  assert.match(patch.body, /\*\*Finished\.\*\*/);
  assert.match(patch.body, /\nrows\n/);
  assert.doesNotMatch(patch.body, /Old text|do not merge/);
  assert.deepEqual(ghCalls().at(-1).args, ['pr', 'ready', '12']);

  routes({ [FIND]: { body: [pull({ body: patch.body })] } });
  assert.equal(pr('status').json.needsFinish, false);
  assert.notEqual(land('ABC-2'), sha);
  assert.equal(pr('status').json.needsFinish, true);
});

withEpic('finish keeps the draft with a reason; a red gate is finished again next time', ({ land, pr, routes, sent, ghCalls }) => {
  const sha = land('ABC-1');
  routes({ [FIND]: { body: [pull({ body: progress() })] }, [PATCH]: { body: pull() } });
  assert.equal(pr('finish', null, '--draft-reason', 'ABC-3 is parked').json.draft, true);
  assert.equal(pr('finish', null, '--gate', 'red', '--draft-reason', 'the gate is red').json.draft, true);
  const [parked, red] = sent('PATCH', `${REPO}/pulls/12`).map((call) => call.body.body);
  assert.match(parked, /\*\*Not finished:\*\* ABC-3 is parked/);
  assert.ok(parked.includes(`finished=${sha}`) && parked.startsWith('Old text.'));
  assert.ok(!red.includes('finished='));
  assert.ok(ghCalls().every((call) => call.key !== 'pr ready'));
});

withEpic('finish reports a blocked draft switch, and publish undoes a finished PR', ({ land, push, pr, routes, ghCalls }) => {
  land('ABC-1');
  push();
  routes({ [FIND]: { body: [pull({ body: progress() })] }, [PATCH]: { body: pull() }, 'pr ready': { status: 1, stderr: 'GraphQL is blocked' } });
  const blocked = pr('finish', null);
  assert.equal(blocked.status, 0);
  assert.equal(blocked.json.draft, true);
  assert.match(blocked.json.note, /GraphQL is blocked/);

  routes({ [FIND]: { body: [pull({ draft: false, body: progress('abc123') })] }, [PATCH]: { body: pull() }, 'pr ready': {} });
  assert.equal(pr('publish', { tickets: [ticket('ABC-1', 'landed')] }).status, 0);
  assert.deepEqual(ghCalls().find((call) => call.args.includes('--undo')).args, ['pr', 'ready', '12', '--undo']);
});

withEpic(
  'status reports the failed checks of the pushed commit when the config lists required checks',
  ({ land, pr, routes }) => {
    land('ABC-1');
    const run = { name: 'gate', status: 'completed', conclusion: 'failure', html_url: 'https://ci/gate', check_suite: { id: 1 } };
    routes({
      [FIND]: { body: [pull({ head: { sha: 'abc' } })] },
      [`GET ${REPO}/commits/abc/check-runs?per_page=100`]: { body: [{ check_runs: [run] }] },
      [`GET ${REPO}/actions/runs?head_sha=abc&per_page=100`]: { body: [{ workflow_runs: [{ check_suite_id: 1, name: 'Gate' }] }] },
      [`GET ${REPO}/commits/abc/statuses?per_page=100`]: { body: [] },
    });
    assert.deepEqual(pr('status').json.checks, { state: 'red', failing: [{ name: 'gate', link: 'https://ci/gate' }] });
  },
  { requiredChecks: ['gate'] },
);

withEpic('status reads no checks when the config lists none', ({ land, pr, routes, ghCalls }) => {
  land('ABC-1');
  routes({ [FIND]: { body: [pull()] } });
  assert.equal(pr('status').json.checks, null);
  assert.equal(ghCalls().length, 1);
});

withEpic('finish --gate red returns a ready PR to draft and records no commit', ({ land, pr, routes, sent, ghCalls }) => {
  land('ABC-1');
  routes({ [FIND]: { body: [pull({ draft: false, body: progress('abc123') })] }, [PATCH]: { body: pull() }, 'pr ready': {} });
  const { json } = pr('finish', null, '--gate', 'red', '--draft-reason', 'gate: a test fails');
  assert.deepEqual([json.draft, json.note], [true, null]);
  assert.deepEqual(ghCalls().at(-1).args, ['pr', 'ready', '12', '--undo']);
  const { body } = sent('PATCH', `${REPO}/pulls/12`)[0].body;
  assert.match(body, /\*\*Not finished:\*\* gate: a test fails$/m);
  assert.ok(!body.includes('finished='));

  routes({ [FIND]: { body: [pull({ draft: false, body: progress() })] }, [PATCH]: { body: pull() }, 'pr ready': { status: 1, stderr: 'GraphQL is blocked' } });
  const blocked = pr('finish', null, '--gate', 'red', '--draft-reason', 'gate: a test fails').json;
  assert.equal(blocked.draft, false);
  assert.match(blocked.note, /as a draft: GraphQL is blocked/);
});

withEpic('finish with parked tickets leaves a PR a person marked ready as it is', ({ land, pr, routes, ghCalls }) => {
  land('ABC-1');
  routes({ [FIND]: { body: [pull({ draft: false, body: progress() })] }, [PATCH]: { body: pull() } });
  assert.equal(pr('finish', null, '--draft-reason', 'ABC-3 is parked').json.draft, false);
  assert.ok(ghCalls().every((call) => call.key !== 'pr ready'));
});

withEpic(
  'with required checks no text on the PR says that the full gate passed',
  ({ land, push, pr, routes, sent }) => {
    land('ABC-1');
    push();
    routes({ [FIND]: { body: [pull({ body: progress() })] }, [PATCH]: { body: pull() }, 'pr ready': {} });
    pr('publish', { tickets: [ticket('ABC-1', 'landed')] });
    pr('finish', null);
    pr('finish', null, '--draft-reason', 'ABC-3 is parked');
    const [running, done, parked] = sent('PATCH', `${REPO}/pulls/12`).map((call) => call.body.body);
    assert.match(running, /do not merge yet.*the full gate \(`gate`, `ios`\) decides once this pull request is ready/);
    assert.match(done, /\*\*Finished\.\*\* The combined diff was reviewed\..*merge only when `gate`, `ios` passed/);
    assert.match(parked, /ABC-3 is parked \(the full gate, `gate`, `ios`, decides once/);
    for (const body of [running, done, parked]) assert.doesNotMatch(body, /full gate and the review|full gate passed/);
  },
  { requiredChecks: ['gate', 'ios'] },
);

withEpic(
  'status keeps a draft pending when its required check was skipped',
  ({ land, pr, routes }) => {
    land('ABC-1');
    const run = { id: 1, name: 'gate', status: 'completed', conclusion: 'skipped', html_url: 'https://ci/gate', check_suite: { id: 1 } };
    routes({
      [FIND]: { body: [pull({ head: { sha: 'abc' } })] },
      [`GET ${REPO}/commits/abc/check-runs?per_page=100`]: { body: [{ check_runs: [run] }] },
      [`GET ${REPO}/actions/runs?head_sha=abc&per_page=100`]: { body: [{ workflow_runs: [{ check_suite_id: 1, name: 'Gate' }] }] },
      [`GET ${REPO}/commits/abc/statuses?per_page=100`]: { body: [] },
    });
    assert.deepEqual(pr('status').json.checks, { state: 'pending', failing: [] });
  },
  { requiredChecks: ['gate'] },
);
