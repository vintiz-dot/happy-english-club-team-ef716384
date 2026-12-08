#!/usr/bin/env bash
# Is $TARGET still main's newest commit? Prints go=yes or go=no for $GITHUB_OUTPUT (.github/workflows/deploy.yml).
# Each deploy job asks first, also on "Re-run failed jobs": deploying an older commit after a newer one would put old
# code back. A newer commit's own run deploys it. Needs GH_TOKEN, GITHUB_REPOSITORY and TARGET.
set -euo pipefail
main=$(gh api "repos/$GITHUB_REPOSITORY/branches/main" --jq .commit.sha)
if [ "$main" = "$TARGET" ]; then
  echo "Deploying ${TARGET:0:7}, main's newest." >&2
  echo "go=yes"
else
  echo "::notice title=Not deployed::${TARGET:0:7} is no longer main's newest (main is ${main:0:7}); that commit's own run deploys it." >&2
  echo "go=no"
fi
