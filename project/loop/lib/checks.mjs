const unmet = (checks, required) =>
  required.filter((name) => !checks.some((check) => check.name === name && check.bucket === 'pass'));

/**
 * A cancelled run counts as red. verify.yml cancels in-progress runs of the same ref, so a
 * cancellation means either a superseded push or a runner that went away, and neither is
 * evidence that the branch is good.
 */
export function verdict(checks, required) {
  const bucket = (name) => checks.filter((check) => check.bucket === name);
  const failing = [...bucket('fail'), ...bucket('cancel')];
  const pending = bucket('pending');
  const waitingFor = unmet(checks, required);

  if (failing.length > 0) return { state: 'red', failing, pending, waitingFor };
  if (pending.length > 0 || waitingFor.length > 0) return { state: 'pending', failing, pending, waitingFor };
  return { state: 'green', failing, pending, waitingFor };
}
