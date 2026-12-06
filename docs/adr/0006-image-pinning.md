# 0006 — Pin every image by multi-arch index digest

- Status: Accepted
- Origin: **Own choice.** The four reference wrappers pin by tag only.
- Date: 2026-12-01

## Context

- **No upstream signatures:** Headscale publishes no image signatures, provenance or SBOM. Tags are mutable.
- **SDK limit:** `images.*.source.dockerTag` rejects a digest reference. Both `name:tag@sha256:…` and `name@sha256:…` fail at pack time with "image archive has no image for the requested platform".

## Decision

- Each image (`headscale`, `lego`, `headplane`) has a one-line `images/<image>.Dockerfile`: `FROM name:tag@sha256:<index digest>`. The manifest references it with `dockerBuild`. buildx resolves the per-arch image under the pinned index, and the image stays unmodified. The manifest's `dockerTag` is not used.
- Docker Hub and GHCR (`ghcr.io/juanfont/headscale`) must serve the same index digest for the Headscale tag. The bump checks it by hand.
- Dependabot doesn't update these digests. Bumps are manual, and the weekly upstream watch ([ADR 0012](0012-upstream-release-watch.md)) reminds us ([`UPDATING.md`](../../UPDATING.md)).
- The digests live in the Dockerfiles only. Don't copy them into docs.

## Consequences

- Upgrades are deliberate and reviewable. The cost is a manual step on each release.
- The Docker test harness pins per-arch digests of its own.
