#!/usr/bin/env bash
# GitHub-hosted Ubuntu runners only. A failure of an unrelated Microsoft
# feed must not remove Chromium dependencies, fonts or any browser checks.
set -euo pipefail
log=$(mktemp)
config=''
cleanup() {
  rm -f -- "$log"
  if [[ -n "$config" ]]; then sudo rm -f -- "$config"; fi
}
trap cleanup EXIT

if npx playwright install --with-deps chromium 2>&1 | tee "$log"; then
  exit 0
else
  status=$?
fi

# Never bypass authentication or retry a browser/test failure. Retry only
# this known apt update error with the image's own signed Ubuntu sources.
if [[ "${RUNNER_ENVIRONMENT:-}" != github-hosted || ! -s /etc/apt/sources.list.d/ubuntu.sources ]] ||
   ! grep -Eq '^E: Failed to fetch https://packages\.microsoft\.com/ubuntu/[^ ]+ +403 ' "$log"; then
  exit "$status"
fi
echo 'Microsoft package index unavailable. Installing all Chromium dependencies from Ubuntu.'
config=$(sudo mktemp /etc/apt/apt.conf.d/99-reader-ci-XXXXXXXX)
printf '%s\n' 'Dir::Etc::sourcelist "/etc/apt/sources.list.d/ubuntu.sources";' \
  'Dir::Etc::sourceparts "-";' | sudo tee "$config" >/dev/null
sudo chmod 644 "$config"
npx playwright install --with-deps chromium
