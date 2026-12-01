#!/usr/bin/env bash
# Compare the pinned upstream versions in upstream.json with each upstream's
# newest stable GitHub release, and open one issue per newer release (ADR 0012).
# It never bumps anything itself.
#
# Usage: scripts/upstream-watch.sh [--dry-run]
# Needs: gh (authenticated; GH_TOKEN in CI), jq. --dry-run only prints.
set -euo pipefail

dry_run=false
[ "${1:-}" = "--dry-run" ] && dry_run=true

cd "$(dirname "$0")/.."

# Review tier per Start9's "Scale scrutiny to the size of the jump"; a 0.x minor
# jump is reviewed like a major one.
tier() {
  local cur=$1 new=$2
  IFS=. read -r cM cm _ <<<"$cur"
  IFS=. read -r nM nm _ <<<"$new"
  if [ "$cM" != "$nM" ] || { [ "$cM" = 0 ] && [ "$cm" != "$nm" ]; }; then
    echo major
  elif [ "$cm" != "$nm" ]; then
    echo minor
  else
    echo patch
  fi
}

jq -c '.components[]' upstream.json | while read -r c; do
  name=$(jq -r .name <<<"$c")
  repo=$(jq -r .repo <<<"$c")
  current=$(jq -r .version <<<"$c")
  drives=$(jq -r .drivesPackageVersion <<<"$c")

  # Newest stable release by version order, not by the "Latest" badge.
  latest=$(gh release list -R "$repo" --exclude-drafts --exclude-pre-releases -L 30 \
    --json tagName,publishedAt |
    jq -r '.[] | select(.tagName | test("^v?[0-9]+\\.[0-9]+\\.[0-9]+$")) | "\(.tagName)\t\(.publishedAt)"' |
    sed 's/^v//' | sort -t$'\t' -k1,1V | tail -n1)
  [ -n "$latest" ] || { echo "$name: no stable release found" >&2; continue; }
  latest_ver=${latest%%$'\t'*}
  published=${latest##*$'\t'}

  newest=$(printf '%s\n%s\n' "$current" "$latest_ver" | sort -V | tail -n1)
  if [ "$newest" = "$current" ]; then
    echo "$name: up to date ($current)"
    continue
  fi

  title="Upstream: $name $latest_ver is available (pinned: $current)"
  level=$(tier "$current" "$latest_ver")
  echo "$name: $current -> $latest_ver ($level review)"

  existing=$(gh issue list --state open --search "in:title \"Upstream: $name $latest_ver\"" --json number --jq 'length')
  if [ "$existing" != 0 ]; then
    echo "  issue already open; skipping"
    continue
  fi

  body="**$name** $latest_ver was released on $published (pinned: $current).

- Release: https://github.com/$repo/releases
- Review scope: **$level** (Start9 packaging guide, *Scale scrutiny to the size of the jump*)
- Follow [UPDATING.md](../blob/master/UPDATING.md)."
  if [ "$drives" = true ]; then
    body+="
- **One minor at a time:** never skip a Headscale minor version (ADR 0007)."
  else
    body+="
- Pin only a release that is **at least 14 days old**. This component never drives the package version."
  fi

  if $dry_run; then
    echo "  [dry-run] would open: $title"
  else
    gh issue create --title "$title" --body "$body" --label upstream >/dev/null 2>&1 ||
      gh issue create --title "$title" --body "$body" >/dev/null
    echo "  opened issue"
  fi
done
