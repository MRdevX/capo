#!/usr/bin/env bash
# Setup script for the shared Claude Code cloud environment; load it with the environment's
# Setup script > Choose file. It runs as root before the environment's variables exist, must
# exit 0, and is cached only when it finishes in about five minutes, so every step is
# best-effort and the slow ones run in parallel.
set -uo pipefail

NODE_MAJOR=24
PNPM_MAJOR=11
TYPST_VERSION=0.15.1

install_node() {
  local base="https://nodejs.org/dist/latest-v${NODE_MAJOR}.x"
  local work sums tarball
  work=$(mktemp -d)
  sums=$(curl -fsSL "$base/SHASUMS256.txt") || return 1
  tarball=$(awk '/linux-x64\.tar\.xz$/ {print $2}' <<<"$sums")
  curl -fsSL -o "$work/$tarball" "$base/$tarball" || return 1
  (cd "$work" && grep " $tarball\$" <<<"$sums" | sha256sum -c --quiet -) || return 1
  tar -xJf "$work/$tarball" -C /usr/local --strip-components=1
  rm -rf "$work"
  /usr/local/bin/npm install -g "pnpm@$PNPM_MAJOR"
}

install_typst() {
  local work
  work=$(mktemp -d)
  curl -fsSL "https://github.com/typst/typst/releases/download/v${TYPST_VERSION}/typst-x86_64-unknown-linux-musl.tar.xz" |
    tar -xJ -C "$work" --strip-components=1 || return 1
  install -m 0755 "$work/typst" /usr/local/bin/typst
  rm -rf "$work"
}

warm_dependencies() {
  install_node || return 1
  local lock
  find / -maxdepth 6 \( -path /proc -o -path /sys -o -path /usr -o -name node_modules \) -prune -o \
    -name pnpm-lock.yaml -type f -print 2>/dev/null |
    while read -r lock; do
      (cd "$(dirname "$lock")" && PATH="/usr/local/bin:$PATH" pnpm install --frozen-lockfile) || true
    done
}

warm_dependencies &
install_typst &
wait

/usr/local/bin/node --version || true
/usr/local/bin/pnpm --version || true
/usr/local/bin/typst --version || true
exit 0
