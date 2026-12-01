# Upstream Headscale, unmodified. Pinned by multi-arch index digest (ADR 0006);
# buildx selects the per-arch image under it. Bump via UPDATING.md.
# Docker Hub and ghcr.io/juanfont/headscale serve the same index for this tag.
FROM headscale/headscale:0.29.8@sha256:f549a444481d7ab0ad8b506a7ee43cadb00001a20fbaec34b56f8ccb136735e0
