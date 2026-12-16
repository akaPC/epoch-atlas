#!/bin/bash
# Bring the Cloudflare mirror to the exact commit GitHub Pages is serving.
#
# Both hosts print their build commit in the page ("BUILD 4235d2a"). When the two
# differ, this checks that commit out into a temporary worktree, builds it for the root
# base path and deploys it with wrangler, using the wrangler login on this machine.
# The working copy is never touched. Only commits already on origin/main are deployed,
# and only the one Pages is serving, so nothing reaches the mirror before it has passed
# CI and gone live on the canonical host.
#
# Usage: scripts/sync-mirror.sh [--dry-run] [--force]
#   --dry-run  report what would happen and deploy nothing
#   --force    deploy even when the two hosts already match

set -euo pipefail

CANONICAL="https://akapc.github.io/epoch-atlas"
MIRROR="https://epoch-atlas.optivmike.workers.dev"
REPO="$(cd "$(dirname "$0")/.." && pwd)"

DRY=0
FORCE=0
for arg in "$@"; do
  case "$arg" in
    --dry-run) DRY=1 ;;
    --force) FORCE=1 ;;
    *) echo "unknown option: $arg" >&2; exit 2 ;;
  esac
done

# The build commit a host is serving, read from its home page.
build_of() {
  curl -fsSL --max-time 60 --retry 2 "$1/?sync=$(date +%s)" \
    | grep -oE 'BUILD (<!-- -->)?[0-9a-f]{7,40}' | head -1 | grep -oE '[0-9a-f]{7,40}$' || true
}

canonical="$(build_of "$CANONICAL")"
mirror="$(build_of "$MIRROR")"

if [ -z "$canonical" ]; then
  echo "sync-mirror: could not read the build commit from $CANONICAL; nothing to compare." >&2
  exit 1
fi

if [ "$canonical" = "$mirror" ] && [ "$FORCE" -eq 0 ]; then
  echo "sync-mirror: in sync. Both hosts serve build $canonical."
  exit 0
fi

echo "sync-mirror: canonical serves $canonical, mirror serves ${mirror:-nothing readable}."

git -C "$REPO" fetch --quiet origin
if ! full="$(git -C "$REPO" rev-parse --verify --quiet "${canonical}^{commit}")"; then
  echo "sync-mirror: commit $canonical is not in this repository; not deploying." >&2
  exit 1
fi
if ! git -C "$REPO" merge-base --is-ancestor "$full" origin/main; then
  echo "sync-mirror: commit $canonical is not on origin/main; not deploying." >&2
  exit 1
fi

if [ "$DRY" -eq 1 ]; then
  echo "sync-mirror: dry run. Would build and deploy $full to $MIRROR."
  exit 0
fi

work="$(mktemp -d "${TMPDIR:-/tmp}/epoch-atlas-mirror.XXXXXX")"
cleanup() {
  cd "$REPO"
  git -C "$REPO" worktree remove --force "$work/src" >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT

git -C "$REPO" worktree add --quiet --detach "$work/src" "$full"
cd "$work/src"
echo "sync-mirror: installing dependencies"
npm ci --silent
echo "sync-mirror: building $canonical for the root base path"
# GITHUB_SHA makes the build print the same seven-character commit as the Pages build.
GITHUB_SHA="$full" ATLAS_BASE=/ npm run build >"$work/build.log" 2>&1 || {
  tail -40 "$work/build.log" >&2
  echo "sync-mirror: build failed; mirror left as it was." >&2
  exit 1
}
echo "sync-mirror: deploying"
npx wrangler deploy >"$work/deploy.log" 2>&1 || {
  tail -40 "$work/deploy.log" >&2
  echo "sync-mirror: deploy failed; mirror left as it was." >&2
  exit 1
}
grep -E "Current Version ID" "$work/deploy.log" || true

# The edge takes a little while to serve the new version everywhere.
for _ in $(seq 1 18); do
  sleep 10
  if [ "$(build_of "$MIRROR")" = "$canonical" ]; then
    echo "sync-mirror: done. Both hosts serve build $canonical."
    exit 0
  fi
done
echo "sync-mirror: deployed, but the mirror did not report build $canonical within three minutes." >&2
exit 1
