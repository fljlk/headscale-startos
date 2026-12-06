# 0012 — Weekly upstream release watch opens an issue

- Status: Accepted
- Origin: **Own choice.** The convention is manual tracking through `UPDATING.md` (`maintaining-a-package.md`, *Chasing upstream*).
- Date: 2026-12-01

## Context

StartOS packages don't follow upstream automatically. A maintainer bumps the pins and publishes a new package. Dependabot can't update image digests that live in Dockerfiles.

## Decision

A scheduled workflow, `.github/workflows/upstream-watch.yml`, runs weekly and can also be started by hand. It runs `scripts/upstream-watch.sh`.

- **Permissions:** `contents: read` and `issues: write`, nothing else. Checkout is pinned by SHA; the rest is the `gh` CLI on the runner.
- **What it checks:** the newest **stable** release of `juanfont/headscale`, `go-acme/lego` and `tale/headplane`, chosen by version order, not by the "Latest" badge.
- **Comparison:** against the versions in `upstream.json`.
- **When something is newer,** it opens one issue per component and never duplicates an open one. The issue holds:
  - the version jump and its review tier (patch, minor or major);
  - the release link;
  - for Headscale, the one-minor-at-a-time reminder ([ADR 0007](0007-upgrade-one-minor-at-a-time.md));
  - for lego and Headplane, the 14-day minimum release age ([`UPDATING.md`](../../UPDATING.md)).
- **Label:** `upstream` if the repository has it, none otherwise.
- **What it never does:** create PRs, push, or touch secrets.

## Consequences

Updates still need a human, by design. The watch only makes sure nobody forgets.
