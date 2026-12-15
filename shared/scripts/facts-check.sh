#!/usr/bin/env bash
# Finds drift between what the Project facts and local rules say and what the repo is.
# Usage: facts-check.sh [extra-facts-file.md ...]
#
# Reads AGENTS.md / CLAUDE.md / CLAUDE.local.md of the repo's main checkout and of its parent
# folder, the files passed as arguments, and .claude/rules/*.md, then checks:
#   paths     every `token` that looks like a path exists (repo root, the file's folder, the end of
#             a tracked path for one written relative to a package, ~ expanded;
#             a glob or <placeholder> is checked up to its last fixed folder; an absolute path
#             outside the home folder is taken for a route and skipped)
#   globs     every `paths:` glob in a rule file's frontmatter matches a tracked file
#   commands  every `yarn x`, `pnpm x`, `npm run x`, `make x` is a package.json script or a Makefile
#             target, when that file exists (a bare name that may be a binary is not checked)
#   map       with a Service map fact: every Source path exists and every key a row names has a
#             row in a Key table (a column holds keys when at least half of its `tokens` outside
#             brackets are keys; a path in another repo, written `other/path` or other `path`, is checked in the sibling folder of that
#             name when it exists, else listed as not checked)
# Prints `file:line: <what is stale>` per problem, then `facts-check: <n> stale, <m> not checked`.
# Exit 0: clean. 1: stale entries found. 2: nothing to check (no facts or rule file found).
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/lib/git.sh"

root=$(main_root . 2>/dev/null || pwd)
parent=$(dirname "$root")
is_repo=0
git -C "$root" rev-parse --git-dir >/dev/null 2>&1 && is_repo=1
stale=0
unchecked=0
files=()
tab=$(printf '\t')

add_file() {
  local file=$1 seen
  [ -f "$file" ] || return 0
  for seen in ${files[@]+"${files[@]}"}; do [ "$seen" -ef "$file" ] && return 0; done
  files+=("$file")
}
for dir in "$root" "$parent"; do
  for name in AGENTS.md CLAUDE.md CLAUDE.local.md; do add_file "$dir/$name"; done
done
for extra in "$@"; do
  [ -f "$extra" ] || { echo "facts-check: no such file: $extra" >&2; exit 2; }
  add_file "$extra"
done
for rule in "$root"/.claude/rules/*.md; do add_file "$rule"; done
if [ ${#files[@]} -eq 0 ]; then
  echo "facts-check: nothing to check (no AGENTS.md, CLAUDE.md, CLAUDE.local.md or .claude/rules in $root)" >&2
  exit 2
fi

show() {
  case $1 in
    "$root"/*) echo "${1#"$root"/}" ;;
    "$HOME"/*) echo "${1/#"$HOME"/\~}" ;;
    *) echo "$1" ;;
  esac
}
problem() { echo "$(show "$1"):$2: $3"; stale=$((stale + 1)); }
skipped() { echo "$(show "$1"):$2: not checked: $3"; unchecked=$((unchecked + 1)); }

# line<TAB>token for every inline `token` outside fenced blocks
tokens() {
  awk '
    /^[ \t]*(```|~~~)/ { fence = !fence; next }
    fence { next }
    {
      rest = $0
      while ((start = index(rest, "`")) > 0) {
        rest = substr(rest, start + 1)
        if ((stop = index(rest, "`")) == 0) break
        print NR "\t" substr(rest, 1, stop - 1)
        rest = substr(rest, stop + 1)
      }
    }' "$1"
}

tracked=
[ "$is_repo" = 1 ] && tracked=$(git -C "$root" ls-files)
# A path relative to a package (`src/`, `api/src/main.ts`) exists when a tracked path ends with it.
in_tree() {
  local path=${1%/}
  grep -qE -- "(^|/)$(sed 's/[][\.*^$+?(){}|]/\\&/g' <<<"$path")(/|\$)" <<<"$tracked"
}
in_history() { [ "$is_repo" = 1 ] && [ -n "$(git -C "$root" log -1 --format=%h -- "$1" 2>/dev/null)" ]; }

# The checkable part of a token: nothing for a non-path, else the path up to its last fixed folder.
path_of() {
  local token=$1
  token=${token%%#*}
  [[ $token =~ ^(.*[^:]):[0-9]+(-[0-9]+)?$ ]] && token=${BASH_REMATCH[1]}
  token=${token%[.,]}
  case $token in
    */*) ;;
    *) return 0 ;;
  esac
  case $token in
    *[[:space:]]* | *://* | -* | //* | *[=\$\(\)\"\'@,\;\|\\\&:!+%]*) return 0 ;;
  esac
  if [[ $token == *[\*\?\[\{\<]* ]]; then
    token=${token%%[\*\?\[\{\<]*}
    case $token in
      */*) token=${token%/*}/ ;;
      *) return 0 ;;
    esac
  fi
  echo "$token"
}

check_paths() {
  local file=$1 dir line token path first sibling found
  dir=$(dirname "$file")
  while IFS=$tab read -r line token; do
    path=$(path_of "$token")
    [ -n "$path" ] || continue
    case $path in
      \~/*)
        [ -e "$HOME/${path#\~/}" ] || problem "$file" "$line" "path \`$token\` does not exist"
        continue ;;
      "$HOME"/* | "$parent"/*)
        [ -e "$path" ] || problem "$file" "$line" "path \`$token\` does not exist"
        continue ;;
      /*) continue ;;
    esac
    [ -e "$root/$path" ] || [ -e "$dir/$path" ] && continue
    if [ "$dir" = "$parent" ]; then
      found=0
      for sibling in "$parent"/*/; do [ -e "$sibling$path" ] && { found=1; break; }; done
      [ "$found" = 1 ] && continue
    fi
    in_tree "$path" && continue
    first=${path%%/*}
    if [[ $path == ./* || $path == ../* || $path == */ || ${path##*/} =~ \.[A-Za-z][A-Za-z0-9]*$ ]] \
      || [ -e "$root/$first" ] || [ -e "$dir/$first" ] || in_history "$first"; then
      problem "$file" "$line" "path \`$token\` does not exist"
    fi
  done < <(tokens "$file")
}

expand_braces() {
  local alt alts
  if [[ $1 =~ ^([^{]*)\{([^{}]*)\}(.*)$ ]]; then
    local pre=${BASH_REMATCH[1]} body=${BASH_REMATCH[2]} post=${BASH_REMATCH[3]}
    IFS=, read -ra alts <<<"$body"
    for alt in ${alts[@]+"${alts[@]}"}; do expand_braces "$pre$alt$post"; done
  else
    echo "$1"
  fi
}

check_globs() {
  local file=$1 line glob pattern hit
  while IFS=$tab read -r line glob; do
    if [ "$is_repo" != 1 ]; then
      skipped "$file" "$line" "glob \`$glob\`: $root is not a git repository"
      continue
    fi
    hit=
    while read -r pattern; do
      pattern=${pattern#./}
      hit=$(git -C "$root" ls-files ":(glob)${pattern#/}" 2>/dev/null | head -1) || true
      [ -n "$hit" ] && break
    done < <(expand_braces "$glob")
    [ -n "$hit" ] || problem "$file" "$line" "paths glob \`$glob\` matches no tracked file"
  done < <(awk '
    function emit(item) {
      gsub(/^[ \t"\047]+|[ \t"\047]+$/, "", item)
      if (item != "") print NR "\t" item
    }
    NR == 1 && $0 != "---" { exit }
    NR > 1 && $0 == "---" { exit }
    /^paths:/ {
      rest = $0; sub(/^paths:[ \t]*/, "", rest); gsub(/^\[|\][ \t]*$/, "", rest)
      listing = (rest == "")
      depth = 0; item = ""
      for (i = 1; i <= length(rest); i++) {
        c = substr(rest, i, 1)
        if (c == "{") depth++
        if (c == "}") depth--
        if (c == "," && depth == 0) { emit(item); item = "" } else item = item c
      }
      emit(item)
      next
    }
    listing && /^[ \t]*-[ \t]/ { item = $0; sub(/^[ \t]*-[ \t]*/, "", item); emit(item); next }
    listing && /^[^ \t#]/ { listing = 0 }' "$file")
}

scripts=
deps=
targets=
if [ -f "$root/package.json" ] && command -v python3 >/dev/null; then
  scripts=$(python3 -I -c 'import json,sys; print("\n".join(json.load(open(sys.argv[1])).get("scripts", {})))' "$root/package.json" 2>/dev/null) || true
  deps=$(python3 -I -c 'import json,sys; d=json.load(open(sys.argv[1])); print("\n".join([*d.get("dependencies", {}), *d.get("devDependencies", {})]))' "$root/package.json" 2>/dev/null) || true
fi
[ -f "$root/Makefile" ] && targets=$(sed -nE 's/^([A-Za-z0-9_.-]+)[[:space:]]*:([^=].*)?$/\1/p' "$root/Makefile")
builtins=" add bin cache config constraints create dedupe dlx exec explain global info init install link node npm pack patch patch-commit plugin rebuild remove run search set stage store unlink unplug up update upgrade upgrade-interactive version why workspace workspaces "

listed() { grep -qxF -- "$2" <<<"$1"; }
prefixed() { grep -q -- "^$(sed 's/[][\.*^$]/\\&/g' <<<"$2")" <<<"$1"; }

check_commands() {
  local file=$1 line token part tool run name rest
  while IFS=$tab read -r line token; do
    while read -r part; do
      [[ $part =~ ^[[:space:]]*(yarn|pnpm|npm|make)([[:space:]]+run)?[[:space:]]+([A-Za-z0-9:_./-]+)(.*)$ ]] || continue
      tool=${BASH_REMATCH[1]} run=${BASH_REMATCH[2]} name=${BASH_REMATCH[3]} rest=${BASH_REMATCH[4]}
      case $name in -*) continue ;; esac
      if [ "$tool" = make ]; then
        [ -f "$root/Makefile" ] || continue
        case $rest in =* | \<* | \**) continue ;; esac
        listed "$targets" "$name" || problem "$file" "$line" "\`make $name\`: no such target in Makefile"
        continue
      fi
      [ -f "$root/package.json" ] || continue
      [ "$tool" = npm ] && [ -z "$run" ] && continue
      [ -z "$run" ] && [[ $builtins == *" $name "* ]] && continue
      if [[ $rest == \<* || $rest == \** ]]; then
        prefixed "$scripts" "$name" || problem "$file" "$line" "\`$tool $name<...>\`: no package.json script starts with \`$name\`"
        continue
      fi
      listed "$scripts" "$name" && continue
      if [ -n "$run" ] || [[ $name == *:* ]]; then
        problem "$file" "$line" "\`$tool${run:+ run} $name\`: no such script in package.json"
      elif ! listed "$deps" "$name" && [ ! -e "$root/node_modules/.bin/$name" ]; then
        skipped "$file" "$line" "\`$tool $name\`: not a script, may be a binary"
      fi
    done < <(printf '%s\n' "$token" | sed -E 's/(&&|\|\||;|\|)/\n/g' | tr -s '\n')
  done < <(tokens "$file")
}

map_of() {
  local file value dir
  for file in ${files[@]+"${files[@]}"}; do
    value=$(grep -m1 -E '^\|[[:space:]]*(\*\*)?Service map(\*\*)?[[:space:]]*\|' "$file" | grep -oE '`[^`]+\.md`' | head -1 | tr -d '`') || true
    [ -n "$value" ] || continue
    dir=$(dirname "$file")
    case $value in
      \~/*) echo "$HOME/${value#\~/}" ;;
      /*) echo "$value" ;;
      *) echo "$dir/$value" ;;
    esac
    return 0
  done
}

# S<TAB>line<TAB>source-path<TAB>word-before-it for each Source token, K<TAB>line<TAB>key for each key with no Key row
map_rows() {
  awk '
    function trim(s) { gsub(/^[ \t]+|[ \t]+$/, "", s); return s }
    function ticks(text, out,   n, rest, at) {
      n = 0; rest = text
      while ((at = index(rest, "`")) > 0) {
        rest = substr(rest, at + 1)
        if ((at = index(rest, "`")) == 0) break
        out[++n] = substr(rest, 1, at - 1); rest = substr(rest, at + 1)
      }
      return n
    }
    function known(want,   key) {
      if (want in keys) return 1
      if (want ~ /\*$/) for (key in keys) if (index(key, substr(want, 1, length(want) - 1)) == 1) return 1
      return 0
    }
    /^\|/ {
      n = split($0, cells, "|")
      if (!inside) {
        inside = 1; kind = tolower(trim(cells[2])); header = 1; source = 0
        for (i = 3; i < n; i++) if (tolower(trim(cells[i])) ~ /^source/) source = i
        next
      }
      if (header) { header = 0; next }
      if (kind == "key") { key = trim(cells[2]); gsub(/`/, "", key); if (key != "") keys[key] = 1 }
      if (kind == "service") {
        for (i = 3; i < n; i++) {
          text = cells[i]
          if (i == source) {
            while ((at = index(text, "`")) > 0) {
              before = trim(substr(text, 1, at - 1)); sub(/^.*[ \t,;]/, "", before)
              text = substr(text, at + 1)
              if ((at = index(text, "`")) == 0) break
              print "S\t" NR "\t" substr(text, 1, at - 1) "\t" (before == "" ? "-" : before)
              text = substr(text, at + 1)
            }
            continue
          }
          gsub(/\([^)]*\)/, "", text)
          count = ticks(text, found)
          for (j = 1; j <= count; j++) {
            { refs++; ref_col[refs] = i; ref_line[refs] = NR; ref_key[refs] = found[j] }
          }
        }
      }
      next
    }
    { inside = 0 }
    END {
      for (r = 1; r <= refs; r++) { total[ref_col[r]]++; if (known(ref_key[r])) hits[ref_col[r]]++ }
      for (r = 1; r <= refs; r++) if (hits[ref_col[r]] * 2 >= total[ref_col[r]] && hits[ref_col[r]] > 0 && !known(ref_key[r])) print "K\t" ref_line[r] "\t" ref_key[r]
    }' "$1"
}

check_map() {
  local map=$1 kind line value repo path first
  while IFS=$tab read -r kind line value repo; do
    if [ "$kind" = K ]; then
      problem "$map" "$line" "key \`$value\` has no row in a Key table"
      continue
    fi
    path=${value%%<*}
    path=${path%%[\*\?]*}
    [ -n "$path" ] || continue
    if [ "$repo" != - ] && [ "$parent/$repo" != "$root" ]; then
      if [ -d "$parent/$repo" ]; then
        [ -e "$parent/$repo/$path" ] || problem "$map" "$line" "source \`$value\` does not exist in sibling repo $repo"
        continue
      fi
      [ -e "$root/$path" ] || skipped "$map" "$line" "source $repo \`$value\`: no folder $repo beside this repo"
      continue
    fi
    [ -e "$root/$path" ] && continue
    first=${path%%/*}
    if [ "$first" != "$path" ] && [ -d "$parent/$first" ] && [ "$parent/$first" != "$root" ]; then
      [ -e "$parent/$path" ] || problem "$map" "$line" "source \`$value\` does not exist in sibling repo $first"
    elif [ -e "$root/$first" ] || in_history "$first"; then
      problem "$map" "$line" "source \`$value\` does not exist"
    else
      skipped "$map" "$line" "source \`$value\`: no folder $first here or beside this repo"
    fi
  done < <(map_rows "$map")
}

for file in "${files[@]}"; do
  check_paths "$file"
  case $file in
    "$root"/.claude/rules/*) check_globs "$file" ;;
  esac
  [ "$(dirname "$file")" = "$parent" ] || check_commands "$file"
done
map=$(map_of)
if [ -n "$map" ] && [ -f "$map" ]; then
  check_map "$map"
fi

echo "facts-check: $stale stale, $unchecked not checked"
[ "$stale" -eq 0 ]
