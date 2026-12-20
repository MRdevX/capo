#!/usr/bin/env bash
# Setup script for the shared Claude Code cloud environment; load it with the environment's
# Setup script > Choose file. It runs as root before the environment's variables exist, must
# exit 0, and is cached only when it finishes in about five minutes, so every step is
# best-effort and the slow ones run in parallel.
set -uo pipefail

NODE_MAJOR=24
PNPM_MAJOR=11
TYPST_VERSION=0.15.1
# The digest GitHub publishes for typst-x86_64-unknown-linux-musl.tar.xz of that release.
TYPST_SHA256=a6d077d0a95eed5a2eba715b2dae06be954f624ccbf85758a03f389ded33118c

install_node() (
  base="https://nodejs.org/dist/latest-v${NODE_MAJOR}.x"
  work=$(mktemp -d)
  trap 'rm -rf "$work"' EXIT
  sums=$(curl -fsSL "$base/SHASUMS256.txt") || exit 1
  tarball=$(awk '/linux-x64\.tar\.xz$/ {print $2}' <<<"$sums")
  curl -fsSL -o "$work/$tarball" "$base/$tarball" || exit 1
  (cd "$work" && grep " $tarball\$" <<<"$sums" | sha256sum -c --quiet -) || exit 1
  tar -xJf "$work/$tarball" -C /usr/local --strip-components=1
  /usr/local/bin/npm install -g "pnpm@$PNPM_MAJOR"
)

install_typst() (
  work=$(mktemp -d)
  trap 'rm -rf "$work"' EXIT
  curl -fsSL -o "$work/typst.tar.xz" \
    "https://github.com/typst/typst/releases/download/v${TYPST_VERSION}/typst-x86_64-unknown-linux-musl.tar.xz" || exit 1
  echo "$TYPST_SHA256  $work/typst.tar.xz" | sha256sum -c --quiet - || exit 1
  tar -xJf "$work/typst.tar.xz" -C "$work" --strip-components=1 || exit 1
  install -m 0755 "$work/typst" /usr/local/bin/typst
)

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
