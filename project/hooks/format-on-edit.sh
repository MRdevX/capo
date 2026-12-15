#!/usr/bin/env bash
# PostToolUse (Edit, Write): format the edited file with a formatter the project already has (Biome, Prettier, Ruff,
# RuboCop or Standard, swift-format). Fails open: never blocks an edit, and never downloads a formatter.
set -uo pipefail

file=$(jq -r '.tool_input.file_path // empty')
[ -n "$file" ] && [ -f "$file" ] || exit 0
cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0

has() { command -v "$1" >/dev/null 2>&1; }
any_file() {
  local candidate
  for candidate in "$@"; do [ -f "$candidate" ] && return 0; done
  return 1
}
run() { "$@" >/dev/null 2>&1; }

# The project's own prettier binary, never its `prettier` script, which may format the whole repo.
with_prettier() {
  any_file .prettierrc .prettierrc.* prettier.config.* \
    || jq -e '.prettier // .dependencies.prettier // .devDependencies.prettier' package.json >/dev/null 2>&1 \
    || return 0
  if [ -f yarn.lock ]; then
    has yarn && run yarn exec prettier --write --ignore-unknown "$file"
  elif [ -f pnpm-lock.yaml ]; then
    has pnpm && run pnpm exec prettier --write --ignore-unknown "$file"
  else
    has npx && run npx --no-install prettier --write --ignore-unknown "$file"
  fi
}

# `uv run --no-sync` uses the project's environment as it is; `uvx` could download ruff.
with_ruff() {
  any_file ruff.toml .ruff.toml || grep -q 'ruff' pyproject.toml 2>/dev/null || return 0
  local runner=(ruff)
  [ -f uv.lock ] && has uv && runner=(uv run --no-sync ruff)
  has "${runner[0]}" || return 0
  run "${runner[@]}" format --quiet "$file"
  run "${runner[@]}" check --fix --quiet "$file"
}

# Standard pulls in rubocop, so a lock file that names both means Standard.
with_rubocop() {
  local linter fix
  if grep -qE '^ +standard \(' Gemfile.lock 2>/dev/null; then
    linter=standardrb fix=--fix
  elif grep -qE '^ +rubocop \(' Gemfile.lock 2>/dev/null; then
    linter=rubocop fix=-A
  else
    return 0
  fi
  if has bundle; then
    run bundle exec "$linter" "$fix" "$file"
  elif has "$linter"; then
    run "$linter" "$fix" "$file"
  fi
}

case "$file" in
  *.py) with_ruff ;;
  *.rb) with_rubocop ;;
  *.swift) has swift-format && run swift-format format --in-place "$file" ;;
  *)
    if any_file biome.json biome.jsonc; then
      [ -x node_modules/.bin/biome ] && run node_modules/.bin/biome format --write --no-errors-on-unmatched "$file"
    else
      case "$file" in
        *.js | *.jsx | *.mjs | *.cjs | *.ts | *.tsx | *.mts | *.cts | *.json | *.jsonc | *.md | *.mdx | *.yaml | *.yml | *.css | *.scss | *.less | *.vue) with_prettier ;;
      esac
    fi
    ;;
esac
exit 0
