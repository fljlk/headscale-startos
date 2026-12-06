# 0010 — CI uses Start9 reusable workflows `@master`

- Status: Accepted
- Origin: **StartOS convention.** All four reference packages do this.
- Date: 2026-12-01

## Context

Our own rule is to pin everything, including Actions by full commit SHA. Start9's community pipeline builds and publishes packages through reusable workflows in `Start9Labs/start-technologies`, referenced at `@master`. After the hand-over, Start9 owns the fork's CI.

## Decision

- **Start9's template callers** (`build`, `pr-retarget`, `release`, `tagAndRelease`, `syncNext`; list and rule in [`CONTRIBUTING.md`](../../CONTRIBUTING.md#tips)) call the reusable workflows at `@master` and are kept exactly as Start9's template ships them.
  - They grant permissions per job (`contents: read` or `write`; `syncNext` also `pull-requests: write`). `build` and `pr-retarget` also set `permissions: {}` at the top. We don't add more.
- **Our own workflows:** `ci.yml` (typecheck, lint, format, i18n, unit tests, gitleaks) and `upstream-watch.yml` ([ADR 0012](0012-upstream-release-watch.md)).
  - `permissions: {}` at the top, and each job requests only what it needs.
  - Every third-party action is pinned by full SHA with a version comment. Dependabot keeps them current.

## Consequences

Start9's workflow changes reach our builds without review. We accept this as the cost of conforming to the community pipeline.
