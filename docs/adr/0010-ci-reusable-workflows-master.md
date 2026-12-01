# 0010 — CI uses Start9 reusable workflows `@master`

- Status: Proposed (exception approved by the user on 2026-11-25)
- Origin: **StartOS convention.** All four reference packages do this.
- Date: 2026-12-01

## Context

Hard rule 4 says to pin everything, including Actions by SHA. Start9's community pipeline builds and publishes packages through reusable workflows in `Start9Labs/start-technologies`, referenced at `@master`. After the hand-over, Start9 owns the fork's CI.

## Decision

- **Build and release:** the five CI workflows call the Start9 reusable workflows at `@master`, exactly like the reference packages.
- **Our own jobs:** lint, unit tests, gitleaks and the image-pin check pin every third-party action by full SHA, with a version comment. Dependabot keeps those up to date.
- **Least privilege:** `permissions: {}` at the top level, and each job requests only what it needs.

## Consequences

Start9's workflow changes reach our builds without review. We accept this as the cost of conforming to the community pipeline.
