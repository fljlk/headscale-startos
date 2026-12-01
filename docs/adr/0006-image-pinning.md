# 0006 — Pin every image by per-arch digest

- Status: Accepted (implemented 2026-12-01)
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

## Implementation (2026-12-01)

- **Tested and rejected:** `dockerTag: 'name:tag@sha256:…'` and `'name@sha256:…'`. Both fail at pack time with "image archive has no image for the requested platform".
- **What the package uses:** a one-line `images/<image>.Dockerfile` per image, `FROM name:tag@sha256:<index digest>`, referenced with `dockerBuild`. buildx resolves the per-arch image under the pinned index.
  - Verified: the aarch64 package contains an aarch64 Headscale binary.
  - The images stay unmodified, since the Dockerfiles have no other instruction.
- **Pins (Docker Hub and GHCR serve identical index digests for Headscale):**
  - Headscale 0.29.8: `sha256:f549a444…35e0`
  - lego v5.6.0: `sha256:6f1583fc…350c`
  - Headplane 0.8.2: `sha256:b053a0a6…6faa`
- **Machine-readable versions** for the upstream watch live in `upstream.json`.

## Consequences

- Upgrades are deliberate and reviewable. The cost is a manual step on each release.
- If `dockerTag@digest` is rejected by `start-cli s9pk pack`, we switch to `ociLayout` built from a digest-pinned pull. The build changes, but the pin doesn't.
