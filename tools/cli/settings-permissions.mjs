// HR-0026: deny rules in front of guard-bash.sh. Claude Code checks them on every subcommand, inside $() and
// subshells too. A space before a trailing * keeps `wrangler deploy *` off `wrangler deployments`; a lone
// trailing ` *` also matches the bare command. Flag-first forms and absolute paths are left to the guard.
const pushTo = (branch) => [
  `git push * ${branch}`,
  `git push * ${branch} *`,
  `git push *:${branch}`,
  `git push *:${branch} *`,
  `git push *refs/heads/${branch}`,
  `git push *refs/heads/${branch} *`,
];
const changes = (tool) =>
  ['apply', 'destroy'].flatMap((verb) => [`${tool} ${verb} *`, `${tool} * ${verb}`, `${tool} * ${verb} *`]);

export const denyGroups = {
  'force push': ['git push --force*', 'git push * --force*', 'git push -f *', 'git push * -f', 'git push * -f *', 'git push * +*'],
  'push to main or master': [...pushTo('main'), ...pushTo('master')],
  'wrangler deploy': ['wrangler deploy *', '* wrangler deploy', '* wrangler deploy *'],
  'wrangler d1 --remote': ['wrangler d1 * --remote*', '* wrangler d1 * --remote*'],
  'terraform, tofu, terragrunt': ['terraform', 'tofu', 'terragrunt'].flatMap(changes),
  kubectl: ['apply', 'create', 'replace', 'delete', 'exec', 'run', 'edit', 'patch', 'set', 'label', 'annotate', 'scale', 'drain', 'cordon', 'rollout restart', 'rollout undo'].map(
    (verb) => `kubectl ${verb} *`,
  ),
  helm: ['upgrade', 'install', 'uninstall', 'delete', 'rollback'].map((verb) => `helm ${verb} *`),
  gcloud: ['gcloud * deploy', 'gcloud * deploy *', 'gcloud * delete', 'gcloud * delete *'],
};

export const houseDenyRules = Object.values(denyGroups)
  .flat()
  .map((pattern) => `Bash(${pattern})`);

// `written` is what the previous sync added (from the lock). Those go and the current list comes back, minus any rule
// the project wrote itself, which stays where it is and is not recorded as ours.
export function mergeHouseDenyRules(settings, written = []) {
  const next = structuredClone(settings ?? {});
  const kept = (next.permissions?.deny ?? []).filter((rule) => !written.includes(rule));
  const ours = houseDenyRules.filter((rule) => !kept.includes(rule));
  next.permissions = { ...next.permissions, deny: [...kept, ...ours] };
  return { settings: next, written: ours };
}

export function missingHouseDenyRules(settings) {
  const deny = settings?.permissions?.deny ?? [];
  return houseDenyRules.filter((rule) => !deny.includes(rule));
}
