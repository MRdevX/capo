// A pull request read over REST, in the shape `gh pr view --json` gives: cloud sessions block `gh pr` (GraphQL).

export function prNumber(pr) {
  const match = /^#?(\d+)$|\/pull\/(\d+)(?:[/?#].*)?$/.exec(String(pr ?? '').trim());
  return match ? Number(match[1] ?? match[2]) : null;
}

// Each reviewer's latest decision counts, as on GitHub: a later approval or a dismissal clears a change request.
function changesRequested(reviews) {
  const latest = new Map();
  for (const review of reviews) {
    if (['APPROVED', 'CHANGES_REQUESTED', 'DISMISSED'].includes(review.state)) latest.set(review.user?.login, review.state);
  }
  return [...latest.values()].includes('CHANGES_REQUESTED');
}

export function pullRequestFrom(pull, reviews) {
  return {
    number: pull.number,
    url: pull.html_url,
    title: pull.title,
    state: pull.merged_at ? 'MERGED' : pull.state === 'closed' ? 'CLOSED' : 'OPEN',
    isDraft: Boolean(pull.draft),
    mergeable: pull.mergeable === false ? 'CONFLICTING' : pull.mergeable ? 'MERGEABLE' : 'UNKNOWN',
    mergeStateStatus: String(pull.mergeable_state ?? 'unknown').toUpperCase(),
    reviewDecision: changesRequested(reviews) ? 'CHANGES_REQUESTED' : null,
    headRefName: pull.head.ref,
    headRefOid: pull.head.sha,
  };
}
