# Architecture Decision Records

Short records of the decisions that shape this package. Each one gives its context, the decision, its consequences, and its **origin**:

- **StartOS convention:** we follow what Start9's docs or reference packages do.
- **Upstream:** Headscale's documented default.
- **Own choice:** a decision made for this package that deviates from or goes beyond the convention.

Statuses are *Proposed* (until CHECKPOINT 2), *Accepted*, *Superseded by NNNN*, or *Rejected*.

| # | Title | Origin | Status |
|---|---|---|---|
| [0001](0001-tls-termination-raw-tcp.md) | StartOS terminates TLS and forwards raw TCP (default certificate mode) | StartOS convention, own binding choice | Proposed |
| [0002](0002-optional-wildcard-dns01.md) | Optional wildcard certificate via DNS-01, with TLS passthrough | Own choice | Proposed |
| [0003](0003-server-url-from-primary-url.md) | `server_url` comes from the primary URL and must be public HTTPS on 443 | StartOS convention + own validation | Proposed |
| [0004](0004-package-owned-config-and-policy.md) | The package owns `config.yaml`; seed a same-user-only policy | Own choice | Proposed |
| [0005](0005-admin-surface.md) | Admin only through actions over the unix socket; no gRPC, metrics or debug exposure | Own choice | Proposed |
| [0006](0006-image-pinning.md) | Pin every image by per-arch digest | Own choice (deviates from references) | Proposed |
| [0007](0007-upgrade-one-minor-at-a-time.md) | Never skip a Headscale minor version | Upstream rule, enforced by us | Proposed |
| [0008](0008-dns-and-node-expiry-defaults.md) | Don't override client DNS; keep node expiry upstream-default with an action | Own choice | Proposed |
| [0009](0009-no-operator-data-in-repo.md) | No operator-specific data in the repository | Own choice | Proposed |
| [0010](0010-ci-reusable-workflows-master.md) | CI uses Start9 reusable workflows `@master` | StartOS convention (user-approved exception) | Proposed |
| [0011](0011-headplane-admin-ui.md) | Bundle Headplane as an optional, private admin UI | Own choice | Proposed |
| [0012](0012-upstream-release-watch.md) | Weekly upstream release watch opens an issue | Own choice | Proposed |
