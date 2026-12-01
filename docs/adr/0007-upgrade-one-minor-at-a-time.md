# 0007 — Never skip a Headscale minor version

- Status: Proposed
- Origin: **Upstream rule** (`docs/setup/upgrade.md`; enforced in code since 0.29, `hscontrol/db/versioncheck.go`), enforced by us as well.
- Date: 2026-12-01

## Context

Headscale requires upgrading one minor version at a time (0.27 → 0.28 → 0.29), always to the latest patch release. Since 0.29 the server refuses to start on a database written by a version more than one minor behind. StartOS installs whatever version the registry offers. If a user skips a release, the package could start a Headscale that refuses its own database.

## Decision

- **Every release has a next-minor successor.** Each package release N+1 targets at most one Headscale minor above release N. Before bumping across a minor, we publish the latest patch of the current minor.
- **Version graph:** the package declares the previous version range explicitly. **[to verify in Phase 3]** Check whether the SDK can refuse an update from a version more than one minor older. If it can't, a pre-start check reads the stored DB version and fails with an actionable health message instead of crash-looping.
- **Release notes:** before each minor upgrade, they recommend a StartOS backup. Headscale's own advice is to back up `db.sqlite` with `-wal`/`-shm`.
- **Migrations:** none for v1 (`down: IMPOSSIBLE` on the first version). Headscale migrates its own database.

## Consequences

- Some users will need several updates in sequence. This is documented.
- `UPDATING.md` carries the checklist: changelog review, config-key changes and newly added listeners (ADR 0005).
