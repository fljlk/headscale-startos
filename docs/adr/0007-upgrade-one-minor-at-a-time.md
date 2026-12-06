# 0007 — Never skip a Headscale minor version

- Status: Accepted
- Origin: **Upstream rule** (`docs/setup/upgrade.md`; enforced in code since 0.29, `hscontrol/db/versioncheck.go`), enforced by us as well.
- Date: 2026-12-01

## Context

Headscale requires upgrading one minor version at a time (0.27 → 0.28 → 0.29), always to the latest patch release. Since 0.29 the server refuses to start on a database written by a version more than one minor behind. StartOS installs whatever version the registry offers. If a user skips a release, the package could start a Headscale that refuses its own database.

## Decision

- **Every release has a next-minor successor.** Each package release N+1 targets at most one Headscale minor above release N. Before bumping across a minor, we publish the latest patch of the current minor.
- **The version graph does not enforce it.** `startos/versions/` declares only `current`, and StartOS then accepts any lower version in one hop. The package adds no pre-start check either. Headscale itself refuses to start on a database from a skipped minor, and the logs say why. The rule is held by release discipline and the upstream watch ([ADR 0012](0012-upstream-release-watch.md)).
- **Release notes:** they recommend a StartOS backup before each minor upgrade. Headscale's own advice is to back up `db.sqlite` with `-wal`/`-shm`.
- **Migrations:** none. `down: IMPOSSIBLE`, and Headscale migrates its own database.

## Consequences

- Some users will need several updates in sequence (README, *Limitations and Differences*).
- [`UPDATING.md`](../../UPDATING.md) carries the checklist.
