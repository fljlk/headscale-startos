# 0012 — Weekly upstream release watch opens an issue

- Status: Proposed (user approved on 2026-12-01)
- Origin: **Own choice.** The convention is manual tracking through `UPDATING.md` (`maintaining-a-package.md`, *Chasing upstream*).
- Date: 2026-12-01

## Context

StartOS packages don't follow upstream automatically. A maintainer bumps the pins and publishes a new package; for community packages, a merge publishes to community-beta, and promotion follows on the maintainer's go-ahead. The StartOS docs describe no automatic service updates. Dependabot can't update image digests that live in TypeScript.

## Decision

A scheduled workflow, `upstream-watch.yml`, runs weekly and can also be started by hand:

- **Permissions:** `permissions: { contents: read, issues: write }`. Third-party actions are pinned by SHA, or not used at all: plain `gh` CLI on the runner.
- **What it checks:** the newest **stable** tag of `juanfont/headscale`, `go-acme/lego` and `tale/headplane`. It reads the tag list, not the "Latest" badge, as `maintaining-a-package.md` advises.
- **Comparison:** against the versions in the pin file (ADR 0006).
- **When something is newer,** it opens one issue per component and never duplicates an open one. The issue holds:
  - the version jump and its tier (patch, minor or major review scope);
  - the release link;
  - for Headscale, the one-minor-at-a-time reminder (ADR 0007);
  - for lego and Headplane, a note that the release must be **at least 14 days old** before pinning.
- **What it never does:** create PRs, push, or touch secrets.

## Consequences

Updates still need a human, by design. The watch only makes sure nobody forgets.
