import assert from 'node:assert/strict';
import { test } from 'node:test';
import { denyGroups, houseDenyRules, mergeHouseDenyRules, missingHouseDenyRules } from './settings-permissions.mjs';

// The documented wildcard rules (code.claude.com/docs/en/permissions#wildcard-patterns): * matches any text, spaces
// included; the rest is literal; `:*` at the end is ` *`; a trailing ` *` that is the only wildcard also matches
// the bare command. The real matcher cannot be called from a test.
function matches(pattern, command) {
  const rule = pattern.endsWith(':*') ? `${pattern.slice(0, -2)} *` : pattern;
  const literal = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (new RegExp(`^${rule.split('*').map(literal).join('.*')}$`, 's').test(command)) return true;
  return rule.endsWith(' *') && rule.indexOf('*') === rule.length - 1 && command === rule.slice(0, -2);
}
const denied = (command, patterns) => patterns.some((pattern) => matches(pattern, command));

const table = {
  'force push': {
    match: [
      'git push --force',
      'git push --force origin feat',
      'git push origin feat --force',
      'git push --force-with-lease origin feat',
      'git push origin feat --force-with-lease=feat:abc123',
      'git push -f',
      'git push -f origin feat',
      'git push origin feat -f',
      'git push origin feat -f --no-verify',
      'git push origin +feat',
      'git push origin +HEAD:feat',
    ],
    not: [
      'git push origin x-fix',
      'git push -u origin feat',
      'git push --follow-tags origin feat',
      'git push origin feat --no-verify',
      'git fetch --force origin',
      'git push origin feat-f',
    ],
  },
  'push to main or master': {
    match: [
      'git push origin main',
      'git push -u origin main',
      'git push origin main --tags',
      'git push origin HEAD:main',
      'git push origin feature:master',
      'git push origin HEAD:main --no-verify',
      'git push origin refs/heads/main',
      'git push origin HEAD:refs/heads/master',
      'git push origin :main',
      'git push origin master',
      'git push origin master --tags',
      'git push origin HEAD:master --no-verify',
      'git push origin refs/heads/main --tags',
      'git push origin HEAD:refs/heads/master --force-if-includes',
    ],
    not: [
      'git push origin feature/main-menu',
      'git push origin main-fix',
      'git push origin domain',
      'git push origin HEAD:main-menu',
      'git push origin HEAD:refs/heads/feature/main',
      'git push origin feat',
      'git pull origin main',
      'git rebase origin/main',
      'git checkout main',
    ],
  },
  'wrangler deploy': {
    match: [
      'wrangler deploy',
      'wrangler deploy --env production',
      'npx wrangler deploy',
      'pnpm exec wrangler deploy',
      'pnpm exec wrangler deploy --env production',
    ],
    not: ['wrangler dev', 'wrangler deployments list', 'pnpm exec wrangler dev', 'npx wrangler deployments list'],
  },
  'wrangler d1 --remote': {
    match: ['wrangler d1 execute db --remote --command "select 1"', 'npx wrangler d1 migrations apply db --remote'],
    not: ['wrangler d1 execute db --local --command "select 1"', 'wrangler d1 list', 'wrangler d1 migrations list db'],
  },
  'terraform, tofu, terragrunt': {
    match: [
      'terraform apply',
      'terraform apply -auto-approve',
      'terraform -chdir=infra apply',
      'terraform -chdir=infra apply -auto-approve',
      'terraform destroy',
      'terraform -chdir=infra destroy',
      'terraform -chdir=infra destroy -auto-approve',
      'tofu apply',
      'tofu -chdir=infra apply',
      'tofu -chdir=infra apply -auto-approve',
      'tofu destroy -auto-approve',
      'tofu -chdir=infra destroy',
      'tofu -chdir=infra destroy -auto-approve',
      'terragrunt apply',
      'terragrunt run-all apply --terragrunt-non-interactive',
      'terragrunt destroy',
      'terragrunt run-all destroy',
      'terragrunt run-all apply',
      'terragrunt run-all destroy --terragrunt-non-interactive',
      'terragrunt run --all apply',
    ],
    not: [
      'terraform plan',
      'terraform plan -destroy',
      'terraform -chdir=infra plan',
      'terraform validate',
      'terraform fmt -check',
      'terraform show',
      'tofu plan',
      'terragrunt run-all plan',
    ],
  },
  kubectl: {
    match: [
      'kubectl apply -f deploy.yaml',
      'kubectl delete pod api-0',
      'kubectl exec -it api-0 -- sh',
      'kubectl edit deployment api',
      'kubectl patch deployment api -p "{}"',
      'kubectl scale deployment api --replicas=0',
      'kubectl drain node-1',
      'kubectl cordon node-1',
      'kubectl rollout restart deployment/api',
      'kubectl rollout undo deployment/api',
      'kubectl create secret generic x --from-literal=a=b',
      'kubectl replace -f deploy.yaml',
      'kubectl run debug --image=busybox',
      'kubectl set image deployment/api api=img:2',
      'kubectl label node node-1 role=db',
      'kubectl annotate pod api-0 note=x',
    ],
    not: [
      'kubectl get pods',
      'kubectl describe deployment api',
      'kubectl logs exec-pod',
      'kubectl rollout status deployment/api',
      'kubectl auth can-i delete pods',
      'kubectl diff -f deploy.yaml',
    ],
  },
  helm: {
    match: ['helm upgrade api ./chart', 'helm install api ./chart', 'helm uninstall api', 'helm delete api', 'helm rollback api 3'],
    not: ['helm list', 'helm status api', 'helm history api', 'helm template api ./chart', 'helm plugin install ./plugin'],
  },
  gcloud: {
    match: [
      'gcloud app deploy',
      'gcloud run deploy api --image img',
      'gcloud functions deploy handler --runtime nodejs22',
      'gcloud --project p container clusters delete main',
      'gcloud run services delete api',
      'gcloud --project p projects delete',
    ],
    not: ['gcloud config list', 'gcloud run services list', 'gcloud run services describe api', 'gcloud auth list'],
  },
};

test('every rule group has a must-match table', () => {
  assert.deepEqual(Object.keys(table).sort(), Object.keys(denyGroups).sort());
});

for (const [group, { match, not }] of Object.entries(table)) {
  for (const command of match) {
    test(`${group} denies: ${command}`, () => assert.ok(denied(command, denyGroups[group])));
  }
  const all = Object.values(denyGroups).flat();
  for (const command of not) {
    test(`${group} allows: ${command}`, () => assert.ok(!denied(command, all)));
  }
}

test('every rule matches at least one must-match command', () => {
  const commands = Object.values(table).flatMap(({ match }) => match);
  const unused = Object.values(denyGroups)
    .flat()
    .filter((pattern) => !commands.some((command) => matches(pattern, command)));
  assert.deepEqual(unused, []);
});

test('the matcher follows the documented wildcard rules', () => {
  assert.ok(matches('ls *', 'ls'));
  assert.ok(!matches('ls *', 'lsof'));
  assert.ok(matches('ls:*', 'ls -la'));
  assert.ok(!matches('* ls *', 'x ls'));
  assert.ok(matches('git * main', 'git push origin main'));
});

test('a first merge adds every rule after the project rules', () => {
  const { settings, written } = mergeHouseDenyRules({ permissions: { allow: ['Bash(pnpm test)'], deny: ['Read(.env)'] } });
  assert.deepEqual(settings.permissions.allow, ['Bash(pnpm test)']);
  assert.deepEqual(settings.permissions.deny, ['Read(.env)', ...houseDenyRules]);
  assert.deepEqual(written, houseDenyRules);
  assert.deepEqual(missingHouseDenyRules(settings), []);
});

test('a re-merge replaces the rules it wrote and drops one no longer on the list', () => {
  const stale = 'Bash(git push --mirror *)';
  const { settings, written } = mergeHouseDenyRules(
    { permissions: { deny: ['Read(.env)', stale, ...houseDenyRules] } },
    [stale, ...houseDenyRules],
  );
  assert.deepEqual(settings.permissions.deny, ['Read(.env)', ...houseDenyRules]);
  assert.deepEqual(mergeHouseDenyRules(settings, written).settings, settings);
});

test('a rule the project wrote stays even when it equals a house rule', () => {
  const own = houseDenyRules[0];
  const { settings, written } = mergeHouseDenyRules({ permissions: { deny: [own] } });
  assert.equal(settings.permissions.deny.filter((rule) => rule === own).length, 1);
  assert.ok(!written.includes(own));
  assert.deepEqual(mergeHouseDenyRules(settings, written).settings.permissions.deny, settings.permissions.deny);
});

test('reports the rules a project lacks', () => {
  assert.deepEqual(missingHouseDenyRules({}), houseDenyRules);
});
