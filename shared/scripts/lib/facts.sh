#!/usr/bin/env bash
# Project facts lookups the scripts share. Source it after lib/git.sh: . "$(dirname "${BASH_SOURCE[0]}")/lib/facts.sh"

# fact_files [dir]: AGENTS.md, CLAUDE.md and CLAUDE.local.md of the main checkout of dir (default .), then of its
# parent folder, the ones that exist, one per line.
fact_files() {
  local root dir name
  root=$(main_root "${1:-.}" 2>/dev/null || pwd)
  for dir in "$root" "$(dirname "$root")"; do
    for name in AGENTS.md CLAUDE.md CLAUDE.local.md; do
      if [ -f "$dir/$name" ]; then echo "$dir/$name"; fi
    done
  done
}

# fact_rows <name> <file>...: the table rows of the fact <name>, bold or not, in file order.
fact_rows() {
  local name=$1
  shift
  [ $# -gt 0 ] || return 0
  grep -hE "^\|[[:space:]]*(\*\*)?$name(\*\*)?[[:space:]]*\|" "$@" 2>/dev/null || true
}
