import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const hooks = dirname(fileURLToPath(import.meta.url));
const project = '/work/project';

function guard(command, env = {}, cwd = project) {
  const result = spawnSync('bash', [join(hooks, 'guard-bash.sh')], {
    input: JSON.stringify({ cwd, tool_input: { command } }),
    env: { ...process.env, CLAUDE_PROJECT_DIR: project, DATABASE_URL: '', ...env },
    encoding: 'utf8',
  });
  return result.status;
}

const blocked = [
  'git push --force origin claude/x',
  'git push -f',
  'git push --force-with-lease origin feat',
  'git push origin +feat',
  'git push origin main',
  'git push origin HEAD:main',
  'git push origin HEAD:refs/heads/main',
  'git push origin feature:master',
  'git push origin refs/heads/main',
  'cd apps/api && git push origin master',
  'git -C /work/project push origin main',
  '/usr/bin/git push --force',
  '/opt/homebrew/bin/git push origin main',
  'wrangler deploy',
  'pnpm exec wrangler deploy --env production',
  'wrangler d1 execute db --remote --command "select 1"',
  'terraform apply -auto-approve',
  'terraform -chdir=infra destroy',
  'tofu apply',
  'tofu destroy -auto-approve',
  'terragrunt apply',
  'terragrunt destroy',
  'terragrunt run-all apply',
  'terragrunt run --all apply',
  'kubectl apply -f deploy.yaml',
  'kubectl delete pod api-0',
  'kubectl -n prod exec -it api-0 -- sh',
  'kubectl --context prod edit deployment api',
  'kubectl patch deployment api -p "{}"',
  'kubectl scale deployment api --replicas=0',
  'kubectl rollout restart deployment/api',
  'kubectl drain node-1',
  'kubectl cordon node-1',
  'kubectl get pods -o name | xargs kubectl delete',
  'helm upgrade api ./chart',
  'helm -n prod install api ./chart',
  'helm uninstall api',
  'helm rollback api 3',
  'gcloud run deploy api --image img',
  'gcloud app deploy',
  'gcloud functions deploy handler --runtime nodejs22',
  'gcloud --project p container clusters delete main',
  'rm -rf /',
  'rm -rf ~/projects',
  'rm -fr /Users/someone/other',
  'rm -rf ../sibling',
  'psql postgres://user@prod.example.com/db -c "DROP TABLE users"',
  'echo "DROP TABLE users" | psql postgres://user@prod.example.com/db',
  'git -c k=v push --force origin x',
  'git --no-pager push origin main',
  'git -C repo -c core.pager=cat push origin +feat',
  'rm -rf "/etc"',
  "rm -rf '/'",
  'rm -r -f /',
  'rm --recursive --force ~',
  'rm -R -f ~/projects',
  'rm -rf /tmp/../etc',
  'rm -rf /work/project/../other',
  'rm -rf $CLAUDE_PROJECT_DIR/../x',
  'psql postgres://u@prod.example.com/app -c "select 1; drop table t"',
  'kubectl create secret generic x --from-literal=a=b',
  'kubectl replace -f deploy.yaml',
  'kubectl set image deployment/api api=img:2',
  'kubectl label node node-1 role=db',
  'kubectl annotate pod api-0 note=x',
  'kubectl run debug --image=busybox',
];

const allowed = [
  'git push -u origin claude/hooks',
  'git push origin feature/main-menu',
  '/usr/bin/git push origin claude/hooks',
  'git status',
  'wrangler dev',
  'wrangler d1 execute db --local --command "select 1"',
  'git push origin HEAD:refs/heads/feature/main',
  'terraform plan',
  'terraform validate',
  'terraform fmt -check',
  'terraform show',
  'tofu plan',
  'terragrunt plan',
  'terragrunt run-all plan',
  'kubectl get pods',
  'kubectl -n prod describe pod api-0',
  'kubectl logs deploy/api --tail=50',
  'kubectl config current-context',
  'kubectl rollout status deployment/api',
  'kubectl get pods | grep delete',
  'helm list',
  'helm status api',
  'helm get values api',
  'helm template api ./chart',
  'helm diff upgrade api ./chart',
  'helm lint ./chart',
  'gcloud logging read "severity>=ERROR" --project p --limit 5',
  'gcloud run services list',
  'gcloud container clusters describe main',
  'gcloud logging read delete --project p',
  'rm -rf node_modules dist',
  'rm -rf /work/project/.turbo',
  'rm -rf /private/tmp/claude-501/scratch',
  'rm file.txt',
  'psql postgres://postgres@localhost:5432/app -c "TRUNCATE TABLE jobs"',
  'echo "git push origin main is blocked"',
  'git --no-pager log --oneline',
  'git -c color.ui=never push origin feat',
  'rm -r docs/old',
  'rm -rf "/work/project/dist"',
  'kubectl config set-context --current --namespace=x',
];

for (const command of blocked) {
  test(`blocks: ${command}`, () => assert.equal(guard(command), 2));
}

for (const command of allowed) {
  test(`allows: ${command}`, () => assert.equal(guard(command), 0));
}

test('blocks DROP when DATABASE_URL points at a remote host', () => {
  assert.equal(guard('psql -c "DROP TABLE users"', { DATABASE_URL: 'postgres://u@db.neon.tech/x' }), 2);
});

const remote = { DATABASE_URL: 'postgres://u@db.neon.tech/x' };

for (const command of [
  'psql -c "TRUNCATE TABLE jobs"',
  'echo "DROP TABLE users" | psql',
  'cat drop.sql | grep -i "drop table" | sqlite3 app.db',
  'pnpm exec prisma db execute --stdin <<< "DROP TABLE users"',
  'docker exec db psql -c "DROP SCHEMA public"',
  'node scripts/reset.js "DROP TABLE users"',
  'find . -name "*.sql" -exec psql -c "DROP TABLE users" {} +',
]) {
  test(`blocks with a remote DATABASE_URL: ${command}`, () => assert.equal(guard(command, remote), 2));
}

for (const command of [
  'rg "DROP TABLE" migrations/',
  'grep -rn "TRUNCATE TABLE" src/',
  'git log -S "DROP TABLE"',
  'git grep -n "drop table" -- prisma',
  'rg -l "DROP TABLE" | head -5',
]) {
  test(`allows with a remote DATABASE_URL: ${command}`, () => assert.equal(guard(command, remote), 0));
}

const hasGitleaks = spawnSync('gitleaks', ['version']).status === 0;

test('blocks a commit whose staged changes contain a secret', { skip: !hasGitleaks }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'guard-leak-'));
  const git = (...args) => spawnSync('git', ['-C', dir, ...args], { encoding: 'utf8' });
  git('init', '-q');
  writeFileSync(join(dir, 'clean.txt'), 'hello\n');
  git('add', 'clean.txt');
  assert.equal(guard('git commit -m clean', {}, dir), 0);
  writeFileSync(join(dir, 'config.js'), "const key = 'ghp_" + 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8' + "';\n");
  git('add', 'config.js');
  assert.equal(guard('git commit -m leak', {}, dir), 2);
  assert.equal(guard(`git -C ${dir} commit -m leak`, {}, '/'), 2);
});

test('scans tracked edits that commit -a takes, and fails open when gitleaks itself fails', { skip: !hasGitleaks }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'guard-leak-'));
  const git = (...args) => spawnSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args]);
  git('init', '-q');
  writeFileSync(join(dir, 'config.js'), 'const key = null;\n');
  git('add', 'config.js');
  git('commit', '-qm', 'init');
  writeFileSync(join(dir, 'config.js'), "const key = 'ghp_" + 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8' + "';\n");
  assert.equal(guard('git commit -m tracked', {}, dir), 0);
  assert.equal(guard('git commit -am tracked', {}, dir), 2);
  assert.equal(guard('git -c a=b commit --all -m tracked', {}, dir), 2);

  writeFileSync(join(dir, '.gitleaks.toml'), 'this is [not toml\n');
  assert.equal(guard('git commit -am tracked', {}, dir), 0);
});

test('warns and allows everything when jq is missing', () => {
  const result = spawnSync('/bin/bash', [join(hooks, 'guard-bash.sh')], {
    input: JSON.stringify({ tool_input: { command: 'git push --force' } }),
    env: { PATH: '/nonexistent' },
    encoding: 'utf8',
  });
  assert.equal(result.status, 0);
  assert.match(result.stderr, /jq is not installed/);
});

test('post-compact prints the branch, ticket and gate', () => {
  const dir = mkdtempSync(join(tmpdir(), 'post-compact-'));
  const git = (...args) => spawnSync('git', ['-C', dir, ...args], { encoding: 'utf8' });
  git('init', '-q', '-b', 'claude/abc-412-reminders');
  writeFileSync(join(dir, 'AGENTS.md'), '| Fact | Value |\n| Gate | `pnpm ci:affected` |\n');
  const result = spawnSync('bash', [join(hooks, 'post-compact.sh')], {
    env: { ...process.env, CLAUDE_PROJECT_DIR: dir },
    encoding: 'utf8',
  });
  assert.equal(result.status, 0);
  assert.match(result.stdout, /Branch: claude\/abc-412-reminders/);
  assert.match(result.stdout, /Ticket: ABC-412/);
  assert.match(result.stdout, /Gate: `pnpm ci:affected`/);
  assert.match(result.stdout, /AGENTS\.md/);
});

test('post-compact in a worktree reads the gate from the main checkout CLAUDE.local.md, bold or not', () => {
  const main = mkdtempSync(join(tmpdir(), 'post-compact-main-'));
  const git = (...args) => spawnSync('git', ['-C', main, ...args], { encoding: 'utf8' });
  git('init', '-q', '-b', 'main');
  git('-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-q', '--allow-empty', '-m', 'init');
  writeFileSync(join(main, 'CLAUDE.local.md'), '| Fact | Value |\n| **Gate** | `make check` |\n');
  const worktree = `${main}-wt`;
  git('worktree', 'add', '-q', '-b', 'claude/abc-7-gate', worktree);
  const result = spawnSync('bash', [join(hooks, 'post-compact.sh')], {
    env: { ...process.env, CLAUDE_PROJECT_DIR: worktree },
    encoding: 'utf8',
  });
  assert.equal(result.status, 0);
  assert.match(result.stdout, /Ticket: ABC-7/);
  assert.match(result.stdout, /Gate: `make check`/);
});

test('post-compact lists commits since the remote default branch', () => {
  const dir = mkdtempSync(join(tmpdir(), 'post-compact-'));
  const git = (...args) => spawnSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], { encoding: 'utf8' });
  const run = () => spawnSync('bash', [join(hooks, 'post-compact.sh')], { env: { ...process.env, CLAUDE_PROJECT_DIR: dir }, encoding: 'utf8' }).stdout;
  git('init', '-q', '-b', 'trunk');
  git('commit', '-q', '--allow-empty', '-m', 'base commit');
  git('update-ref', 'refs/remotes/origin/trunk', 'HEAD');
  git('symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/trunk');
  git('checkout', '-q', '-b', 'feat/abc-1-x');
  git('commit', '-q', '--allow-empty', '-m', 'branch commit');
  assert.match(run(), /Commits on this branch:\n {4}\w+ branch commit\n(?! {4})/);
  git('symbolic-ref', '-d', 'refs/remotes/origin/HEAD');
  assert.doesNotMatch(run(), /Commits on this branch/);
  git('update-ref', 'refs/remotes/origin/master', 'trunk');
  assert.match(run(), /Commits on this branch:\n {4}\w+ branch commit\n(?! {4})/);
});

test('post-compact finds the same Gate row as fact_rows in shared/scripts/lib/facts.sh', () => {
  const parent = mkdtempSync(join(tmpdir(), 'post-compact-parity-'));
  const dir = join(parent, 'repo');
  spawnSync('git', ['init', '-q', '-b', 'feat/abc-9-x', dir]);
  writeFileSync(join(parent, 'AGENTS.md'), '| Gate | `make parent` |\n');
  writeFileSync(join(dir, 'CLAUDE.local.md'), '| **Gate** | `pnpm "quoted" gate` |\n');
  const lib = join(hooks, '../../shared/scripts/lib');
  const shell = spawnSync('bash', ['-c', `. "${lib}/git.sh"; . "${lib}/facts.sh"; fact_files "$1" | while read -r f; do fact_rows Gate "$f"; done | head -1 | cut -d'|' -f3`, '-', dir], { encoding: 'utf8' });
  const hook = spawnSync('bash', [join(hooks, 'post-compact.sh')], { env: { ...process.env, CLAUDE_PROJECT_DIR: dir }, encoding: 'utf8' });
  assert.match(hook.stdout, /Gate: `pnpm "quoted" gate`\n/);
  assert.equal(`Gate: ${shell.stdout.trim()}`, /Gate: .*/.exec(hook.stdout)[0]);
});

test('post-compact reads a lowercase ticket only after a slash in the branch name', () => {
  const dir = mkdtempSync(join(tmpdir(), 'post-compact-'));
  spawnSync('git', ['init', '-q', '-b', 'release-2024', dir]);
  const result = spawnSync('bash', [join(hooks, 'post-compact.sh')], { env: { ...process.env, CLAUDE_PROJECT_DIR: dir }, encoding: 'utf8' });
  assert.match(result.stdout, /Branch: release-2024/);
  assert.doesNotMatch(result.stdout, /Ticket:/);
});
