#!/bin/zsh
# PreToolUse (Bash), user level: ask before anything leaves the machine, deny error-tracker writes and secret reads.
# Rules live in outbound-gate.jq. Fails open: a broken hook must not brick every Bash call.
# Branches matching a glob in ~/.config/outbound-gate/auto-branches (one per line, e.g. `security/*`) push and open
# draft PRs without asking, for unattended routines.
# ponytail: text matching, so `bash -c`, xargs and scripts slip through; the sandbox is the upgrade path.
setopt nounset pipefail
input=$(cat)
IFS=$'\t' read -r decision kind reason dir <<<"$(jq -r -f ${0:A:h}/outbound-gate.jq <<<"$input" 2>/dev/null)"
[[ -n $decision ]] || exit 0

allow=${OUTBOUND_GATE_AUTO_BRANCHES:-$HOME/.config/outbound-gate/auto-branches}
if [[ ($kind == git || $kind == ghprcreate) && -r $allow ]]; then
  cmd=$(jq -r '.tool_input.command' <<<"$input")
  branch=$(git -C "${dir/#\~/$HOME}" branch --show-current 2>/dev/null)
  while IFS= read -r glob; do
    [[ -z $glob || $glob == \#* ]] && continue
    [[ -n $branch && $branch == ${~glob} ]] && exit 0
    prefix=${glob%%\**}
    [[ $kind == git && $cmd =~ "push[^;&|]*[[:space:]]${prefix}" ]] && exit 0
    [[ $kind == ghprcreate && $cmd =~ "--head[ =]${prefix}" ]] && exit 0
  done < $allow
fi

jq -n --arg d "$decision" --arg r "$reason" \
  '{hookSpecificOutput: {hookEventName: "PreToolUse", permissionDecision: $d, permissionDecisionReason: $r}}'
