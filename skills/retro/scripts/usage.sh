#!/usr/bin/env bash
# Skill and subagent run counts from Claude Code transcripts since a date, plus capo's skills and
# agents that were never run. Local read only.
# Usage: usage.sh YYYY-MM-DD [project-folder glob, default all]
set -euo pipefail
since=${1:?usage: usage.sh YYYY-MM-DD [glob]}
glob=${2:-*}
skills=$(cd -P "$(dirname "$0")/../.." && pwd)
agents=$(dirname "$skills")/agents
cd ~/.claude/projects 2>/dev/null || { echo "usage.sh: no ~/.claude/projects to read" >&2; exit 1; }
tmp=$(mktemp); trap 'rm -f "$tmp"' EXIT
find . -path "./$glob/*" -name '*.jsonl' -newermt "$since" -print0 | xargs -0 jq -r --arg since "$since" '
  select((.timestamp // "") >= $since) |
  if .type == "assistant" then .message.content[]? | select(.type == "tool_use")
    | if .name == "Skill" then "skill\t\(.input.skill)" elif .name == "Agent" then "agent\t\(.input.subagent_type // "general-purpose")" else empty end
  elif .type == "user" and (.message.content | type) == "string" then
    .message.content | capture("<command-name>/(?<s>[\\w:-]+)</command-name>") | "skill\t\(.s)"
  else empty end' 2>/dev/null | sed -E $'s/\t(collie|capo):/\t/' > "$tmp" || true
for kind in skill agent; do
  echo "## ${kind}s since $since"
  awk -F'\t' -v k=$kind '$1 == k {print $2}' "$tmp" | sort | uniq -c | sort -rn
  echo
done
echo "## capo skills and agents never run since $since"
find "$skills" -mindepth 1 -maxdepth 1 -type d | sort | while IFS= read -r s; do grep -q "^skill	${s##*/}$" "$tmp" || echo "skill ${s##*/}"; done
find "$agents" -maxdepth 1 -name '*.md' | sort | while IFS= read -r a; do n=${a##*/}; grep -q "^agent	${n%.md}$" "$tmp" || echo "agent ${n%.md}"; done
