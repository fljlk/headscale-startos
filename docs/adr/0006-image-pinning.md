# 0006 — Pin every image by per-arch digest

- Status: Proposed
- Origin: **Own choice.** The four reference wrappers pin by tag only.
- Date: 2026-12-01

## Context

- **No upstream signatures:** Headscale publishes no image signatures, provenance or SBOM. Tags are mutable.
- **lego:** `goacme/lego` publishes BuildKit attestation manifests alongside its images (seen in `imagetools inspect`, v5.8.2).
- **Digest support in the SDK:** whether `images.*.source.dockerTag` accepts a digest reference is not documented and is tested in Phase 3. `ociLayout` verifies digests and is the fallback.

## Decision

- Reference `headscale/headscale` and `goacme/lego` by digest. Record the index digest and each per-arch digest in `UPDATING.md` and in a machine-readable pin file used by CI.
- A CI job, read-only and run without secrets, checks two things:
  - Docker Hub and GHCR (`ghcr.io/juanfont/headscale`) serve the same index digest for the pinned tag;
  - the pinned digests still match what the tag resolves to, and warns on drift.
- Dependabot doesn't update digests. Bumps go through `UPDATING.md`, which includes the one-minor rule (ADR 0007).

## Consequences

- Upgrades are deliberate and reviewable. The cost is a manual step on each release.
- If `dockerTag@digest` is rejected by `start-cli s9pk pack`, we switch to `ociLayout` built from a digest-pinned pull. The build changes, but the pin doesn't.
