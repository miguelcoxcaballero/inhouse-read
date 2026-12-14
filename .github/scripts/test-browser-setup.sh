#!/usr/bin/env bash
# Exercise the recovery path in a temporary directory. No system changes.
set -euo pipefail
root=$(mktemp -d)
trap 'rm -rf -- "$root"' EXIT
export root RUNNER_ENVIRONMENT=github-hosted
mkdir -p "$root/apt.conf.d" "$root/sources.list.d"
echo "test fixture" > "$root/sources.list.d/ubuntu.sources"
sed "s|/etc/apt/|$root/|g" .github/scripts/install-test-browser.sh > "$root/setup.sh"
sudo() { "$@"; }
npx() {
  [[ "$*" == 'playwright install --with-deps chromium' ]] || return 9
  echo call >> "$root/calls"
  if compgen -G "$root/apt.conf.d/99-reader-ci-*" >/dev/null; then
    grep -q 'ubuntu.sources' "$root"/apt.conf.d/99-reader-ci-* || return 10
    return "$retry"
  fi
  echo "$message" >&2
  return "$first"
}
export -f sudo npx
check() {
  export message="$1" first="$2" retry="$3"
  : > "$root/calls"
  result=0
  bash "$root/setup.sh" || result=$?
  [[ "$result" == "$4" && $(wc -l < "$root/calls") == "$5" ]]
  [[ -z $(ls -A "$root/apt.conf.d") ]]
}
failed='E: Failed to fetch https://packages.microsoft.com/ubuntu/26.04/prod/dists/resolute/InRelease  403  Forbidden'
check 'ok' 0 0 0 1
check 'Chromium failed' 1 0 1 1
check 'E: Failed to fetch https://archive.ubuntu.com/ubuntu/index  403  Forbidden' 100 0 100 1
check "$failed" 100 0 0 2
check "$failed" 100 7 7 2
export RUNNER_ENVIRONMENT=self-hosted
check "$failed" 100 0 100 1
