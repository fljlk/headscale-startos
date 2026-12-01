# Upstream lego (ACME client), unmodified. Used only in wildcard certificate
# mode, and as the shell-capable image for the ownership oneshot.
# Pinned by multi-arch index digest (ADR 0006). Bump via UPDATING.md.
FROM goacme/lego:v5.6.0@sha256:6f1583fc026a455ea46a7a5858c576105bb69c2e2de69db391cab7f14750350c
